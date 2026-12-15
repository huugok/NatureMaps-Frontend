import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { NearbyNudge } from './nudges'

// Compañero del modo aventura: un murciélago explorador pequeño que pasea por la parte baja de la
// pantalla de inicio. Al tocarlo suelta un corazón y anima a cazar. A los pocos segundos de entrar,
// si hay una planta del catálogo cerca, se para y avisa, y ofrece llevar al mapa justo a ella.

/** Espera antes del aviso, para que no salte antes de que la persona vea la pantalla. */
export const COMPANION_ALERT_DELAY_MS = 4000
const CHEER_MS = 3200
const HEART_MS = 1400

// Plantas ya avisadas en esta sesión: al volver al inicio no se repite el mismo aviso.
const told = new Set<number>()

export function Companion({ nearby }: { nearby: NearbyNudge | null }) {
  const { t } = useApp()
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [cheering, setCheering] = useState(false)
  const [happy, setHappy] = useState(false)
  const [hearts, setHearts] = useState<number[]>([])
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const beat = useRef(0)

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => { timers.current.delete(id); fn() }, ms)
    timers.current.add(id)
    return id
  }, [])

  useEffect(() => {
    const pending = timers.current
    later(() => setReady(true), COMPANION_ALERT_DELAY_MS)
    return () => { pending.forEach(clearTimeout); pending.clear() }
  }, [later])

  const alerting = ready && !dismissed && nearby !== null && !told.has(nearby.speciesId)

  const pet = () => {
    const id = ++beat.current
    setHearts((list) => [...list, id])
    later(() => setHearts((list) => list.filter((h) => h !== id)), HEART_MS)
    setHappy(true)
    later(() => setHappy(false), 700)
    if (alerting) return
    setCheering(true)
    if (cheerTimer.current) clearTimeout(cheerTimer.current)
    cheerTimer.current = later(() => setCheering(false), CHEER_MS)
  }

  const close = () => {
    if (nearby) told.add(nearby.speciesId)
    setDismissed(true)
  }

  const goToMap = () => {
    if (!nearby) return
    told.add(nearby.speciesId)
    const params = new URLSearchParams({ verEspecie: String(nearby.speciesId) })
    if (nearby.latitude !== undefined && nearby.longitude !== undefined) {
      params.set('lat', String(nearby.latitude))
      params.set('lon', String(nearby.longitude))
    }
    navigate(`/mapa?${params}`)
  }

  const name = t('adv.companion.bat')
  return (
    <div className="companion" data-alerting={alerting} data-happy={happy} data-testid="companion">
      <div className="companion__track">
        <button type="button" onClick={pet} className="companion__sprite" aria-label={name}>
          <span className="companion__face">
            <img src="/images/companion/murcielago.webp" alt="" width="72" draggable={false} className="companion__img" />
          </span>
        </button>
        {hearts.map((id) => (
          <svg key={id} className="companion__heart" style={{ '--dx': `${((id % 5) - 2) * 10}px` } as React.CSSProperties} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11Z" />
          </svg>
        ))}
      </div>
      {alerting && nearby && (
        <div role="status" className="companion__bubble companion__bubble--alert">
          <button type="button" onClick={close} aria-label={t('adv.companion.close')} className="companion__close"><X size={14} aria-hidden="true" /></button>
          <p className="companion__title">{t('adv.companion.near')}</p>
          <p className="companion__desc">{t('adv.near.desc', { name: nearby.name, distance: nearby.distance })}</p>
          <button type="button" onClick={goToMap} className="companion__go">{t('adv.companion.go')}</button>
        </div>
      )}
      {cheering && !alerting && <p role="status" className="companion__bubble">{t('adv.companion.cheer')}</p>}
    </div>
  )
}
