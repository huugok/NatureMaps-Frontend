import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Footprints } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useApp } from '../../context/useApp'
import { getDiscoveryRoutes, getNearbyTarget } from '../../services/adventure'
import type { DiscoveryRoute } from '../../services/adventure'
import { setSimulatedPosition, simulatedPosition, subscribeSimulatedPosition, walkSimulated } from '../../services/simulatedLocation'
import { AdventureButton } from './AdventureShell'

const STEP_METERS = 5

/**
 * Solo para pruebas (backend local): permite «estar» en València desde cualquier sitio. Teletransporta
 * al inicio de cada ruta o junto a la planta sin cazar más cercana, y mueve la posición con flechas
 * (pasos de 5 m) como si se caminase. La app entera (mapa, planta cercana, caza) usa esa posición.
 */
export function SimulatedPositionPanel() {
  const { t } = useApp()
  const position = useSyncExternalStore(subscribeSimulatedPosition, simulatedPosition)
  const [routes, setRoutes] = useState<DiscoveryRoute[]>([])
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getDiscoveryRoutes().then((data) => { if (!cancelled) setRoutes(data.routes) }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  const goNearPlant = async () => {
    setMessage(null)
    if (!position) return
    try {
      const { target } = await getNearbyTarget(position.latitude, position.longitude)
      if (!target) { setMessage(t('adv.sim.noPlant')); return }
      // A unos 30 m al sur de la planta: hay que acercarse (caminar o «Avanzar») hasta los 20 m para que aparezca el brillo.
      setSimulatedPosition({ latitude: target.latitude - 0.00027, longitude: target.longitude })
    } catch {
      setMessage(t('adv.test.error'))
    }
  }

  return (
    <section aria-label={t('adv.sim.title')} className="adv-glass flex flex-col gap-2 rounded-card border-2 border-dashed border-[#29A5AA] p-4">
      <h2 className="flex items-center gap-2 font-bold"><Footprints size={18} aria-hidden="true" />{t('adv.sim.title')}</h2>
      <p className="text-small">{t('adv.sim.desc')}</p>
      <p className="text-small font-bold" aria-live="polite">
        {position ? t('adv.sim.at', { lat: position.latitude.toFixed(5), lon: position.longitude.toFixed(5) }) : t('adv.sim.off')}
      </p>
      <div className="flex flex-wrap gap-2">
        {routes.map((route) => (
          <button
            key={route.id}
            type="button"
            onClick={() => setSimulatedPosition(route.start)}
            className="min-h-10 rounded-full bg-[#E6F6F3] px-3 text-small font-bold text-[#0B4F52] active:scale-95"
          >
            {t('adv.sim.goTo', { name: t(`adv.route.${route.id}` as Parameters<typeof t>[0]) })}
          </button>
        ))}
      </div>
      {position && (
        <>
          <AdventureButton variant="glass" onClick={() => void goNearPlant()}>{t('adv.sim.nearPlant')}</AdventureButton>
          <div className="mx-auto grid grid-cols-3 gap-1" role="group" aria-label={t('adv.sim.walk', { n: STEP_METERS })}>
            <span />
            <Step label={t('adv.dir.n')} onClick={() => walkSimulated(STEP_METERS, 0)}><ArrowUp size={20} aria-hidden="true" /></Step>
            <span />
            <Step label={t('adv.dir.o')} onClick={() => walkSimulated(0, -STEP_METERS)}><ArrowLeft size={20} aria-hidden="true" /></Step>
            <span className="grid place-items-center text-caption font-bold">{STEP_METERS} m</span>
            <Step label={t('adv.dir.e')} onClick={() => walkSimulated(0, STEP_METERS)}><ArrowRight size={20} aria-hidden="true" /></Step>
            <span />
            <Step label={t('adv.dir.s')} onClick={() => walkSimulated(-STEP_METERS, 0)}><ArrowDown size={20} aria-hidden="true" /></Step>
            <span />
          </div>
          <AdventureButton variant="plain" onClick={() => setSimulatedPosition(null)}>{t('adv.sim.stop')}</AdventureButton>
        </>
      )}
      {message && <p role="alert" className="font-bold text-danger">{message}</p>}
    </section>
  )
}

function Step({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-12 place-items-center rounded-full bg-[#29A5AA] text-white active:scale-95">
      {children}
    </button>
  )
}
