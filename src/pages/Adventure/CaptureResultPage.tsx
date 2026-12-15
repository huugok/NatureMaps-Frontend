import { CheckCircle2, Info, Leaf, Sprout, ZapOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { getAdventureCatalog } from '../../services/adventure'
import type { CaptureResult } from '../../services/adventure'
import { AdventureButton, AdventureShell } from './AdventureShell'
import { EnergyChip } from './EnergyChip'
import { playAchievementSound, playRewardSound } from './music'
import { achievementName } from './names'
import { BotanicalCard } from './BotanicalCard'
import { CaptureBloom } from './CaptureBloom'
import { useSpeciesInfo } from './catalogNames'
import { rarityOf } from './rarity'
import { catalogPhoto } from './virtualRoute'
import type { Rarity } from './rarity'

export interface CaptureResultState {
  result: CaptureResult
  /** Nombre común (o científico) de la planta identificada. */
  name: string
  /** Foto que hizo el jugador. */
  photo: string | null
  /** Viene de la ruta virtual: dirección a la que vuelve el botón principal para seguir con la misma ruta. */
  virtual?: string
}

const ICONS = { registrada: CheckCircle2, 'ya-registrada': Leaf, 'fuera-del-catalogo': Info, 'sin-energia': ZapOff, 'sin-semillas': Sprout, 'no-coincide': Info }

/** Resultado de una caza (pantallas 4b, 4c, 5 y «Sin energía» del diseño). */
export function CaptureResultPage() {
  const { t, lang } = useApp()
  const navigate = useNavigate()
  const data = useLocation().state as CaptureResultState | null
  const registered = data?.result?.status === 'registrada'
  // Planta nueva en la colección (con la cámara o con la caza de semillas): suena el premio al llegar aquí.
  useEffect(() => { if (registered) playRewardSound() }, [registered])
  const won = (data?.result?.newAchievements.length ?? 0) > 0
  useEffect(() => { if (won) playAchievementSound(registered ? 0.8 : 0) }, [won, registered])
  // Rareza: se calcula con el catálogo; mientras llega (o si falla) la carta sale como común.
  const [rarity, setRarity] = useState<Rarity>('comun')
  const [scientificName, setScientificName] = useState<string | null>(null)
  const info = useSpeciesInfo(lang)
  const speciesId = data?.result?.speciesId ?? null
  useEffect(() => {
    if (!registered || speciesId === null) return
    let cancelled = false
    getAdventureCatalog()
      .then((catalog) => {
        const entry = catalog.species.find((s) => s.speciesId === speciesId)
        if (cancelled || !entry) return
        setRarity(rarityOf(entry.locations, catalog.species.map((s) => s.locations)))
        setScientificName(entry.scientificName)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [registered, speciesId])
  if (!data?.result) return <Navigate to="/aventura/juego" replace />
  const { result, name } = data
  // Tu foto manda; si la planta llega de la ruta (sin foto tuya), se enseña la del catálogo.
  const item = speciesId === null ? undefined : info.get(speciesId)
  const photo = data.photo ?? (scientificName ? catalogPhoto(scientificName, item?.image?.url) : item?.image?.url) ?? null
  const Icon = ICONS[result.status]
  const form = result.state.profile?.titleForm ?? 'neutro'

  return (
    <AdventureShell title={t(`adv.capture.${result.status}.title`)} back="/aventura/juego" background={result.state.profile?.applied.background}>
      <div className="adv-glass flex flex-col items-center gap-3 rounded-card p-5 text-center">
        {registered ? (
          <div className="relative flex justify-center py-2">
            <CaptureBloom />
            <BotanicalCard name={name} photo={photo} rarity={rarity} rarityLabel={t(`adv.rarity.${rarity}`)} />
          </div>
        ) : photo
          ? <img src={photo} alt="" className="size-40 rounded-card object-cover shadow-raised" />
          : <Icon size={48} aria-hidden="true" />}
        <p className="text-pretty font-bold">{t(`adv.capture.${result.status}.desc`, { name })}</p>
        {result.status === 'registrada' && (
          <p className="rounded-full bg-[#29A5AA] px-4 py-1.5 font-display text-heading text-white">{t('adv.capture.xp', { xp: result.xp })}</p>
        )}
        {result.newAchievements.length > 0 && (
          <p role="status" className="font-bold">{t('adv.ach.new', { name: result.newAchievements.map((id) => achievementName(id, lang, form)).join(', ') })}</p>
        )}
        {result.seedsGifted !== undefined && result.seedsGifted > 0 && (
          <p role="status" className="font-bold text-[#0B4F52]">{t('adv.capture.gift', { n: result.seedsGifted })}</p>
        )}
        {result.completedRoutes && result.completedRoutes.length > 0 && (
          <p role="status" className="font-bold text-[#0B4F52]">{t('adv.routes.completed')}</p>
        )}
        <EnergyChip energy={result.energy} />
      </div>
      <div className="flex flex-col gap-3">
        {result.status === 'sin-energia' ? (
          <>
            <AdventureButton onClick={() => navigate('/rutas')}>{t('adv.capture.routes')}</AdventureButton>
            <AdventureButton variant="glass" onClick={() => navigate('/aventura/coleccion')}>{t('adv.capture.catalog')}</AdventureButton>
          </>
        ) : (
          <>
            <AdventureButton onClick={() => navigate(data.virtual ?? '/escanear')}>{data.virtual ? t('adv.virtual.continue') : result.status === 'fuera-del-catalogo' ? t('adv.capture.again') : t('adv.capture.keep')}</AdventureButton>
            <AdventureButton variant="glass" onClick={() => navigate('/aventura/coleccion')}>{t('adv.capture.catalog')}</AdventureButton>
          </>
        )}
      </div>
    </AdventureShell>
  )
}
