import { BookOpen, Leaf, Lock, Route, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { Mission } from '../../services/adventure'
import { AdventureButton } from './AdventureShell'
import { ACTION_LINKS, FROM_ADVENTURE } from './names'

/** Misiones fáciles que, al recogerlas, dan además un sobre de semillas (igual que en el backend). */
const PACK_MISSIONS = ['articulos-2', 'zonas-2', 'rutas-3', 'ruta-botanica']

const MISSION_ICONS = { leaf: Leaf, star: Star, route: Route, book: BookOpen }

/** Fila de misión: icono, nombre, progreso y botón de recoger si está completada. */
/**
 * `onSimulate`: solo con el backend local (panel de pruebas). Las misiones de caza piden la
 * cámara y Pl@ntNet, que en el ordenador no se pueden usar; así se prueban igual.
 */
export function MissionRow({ mission, onClaim, onSimulate, justClaimed = false, dark = false }: {
  mission: Mission
  onClaim: (m: Mission) => void
  onSimulate?: () => void
  /** Recién recogida: estallido de luz, chispas y «+XP» flotando (dura ~1,6 s). */
  justClaimed?: boolean
  dark?: boolean
}) {
  const { t } = useApp()
  const Icon = mission.pending || (mission.progress === 0 && !mission.completed) ? Lock : MISSION_ICONS[mission.icon]
  const locked = mission.pending || mission.progress === 0
  const percent = Math.round((mission.progress / mission.goal) * 100)
  const ready = mission.completed && !mission.claimed && !mission.pending
  return (
    <div className={`relative flex items-center gap-3 ${locked && !dark ? 'opacity-75' : ''}`}>
      <span className={`relative grid size-11 shrink-0 place-items-center rounded-full ${locked ? 'bg-[#12393A]/5' : ready ? 'bg-[#FFF1DC] text-[#B5651D]' : 'bg-[#E6F6F3]'}`}>
        {ready && (
          <span aria-hidden="true" className="adv-fx pointer-events-none absolute -inset-1.5 rounded-full adv-ready" style={{ animation: 'adv-glow 1.6s ease-in-out infinite' }} />
        )}
        <Icon size={20} aria-hidden="true" className="relative" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t(`adv.mission.${mission.id}` as Parameters<typeof t>[0])}</p>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#C1E1DD]">
            <div className="h-full rounded-full bg-[#29A5AA]" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-caption">{mission.progress}/{mission.goal}</span>
        </div>
        <p className="mt-0.5 text-caption opacity-90">
          {mission.pending ? t('adv.missions.soon') : mission.claimed ? t('adv.missions.claimed') : mission.progress === 0 ? t('adv.missions.notStarted') : `+${mission.xp} XP`}
          {!mission.claimed && !mission.pending && PACK_MISSIONS.includes(mission.id) && <> · {t('adv.pack.badge')}</>}
        </p>
      </div>
      {!mission.completed && !mission.pending && ACTION_LINKS[mission.id] && (
        <div className="flex shrink-0 flex-col items-stretch gap-1.5">
          <Link to={ACTION_LINKS[mission.id].to} state={FROM_ADVENTURE} className="rounded-full bg-[#E6F6F3] px-3 py-2 text-center text-caption font-bold text-[#0B4F52] hover:bg-[#D4EFEA]">
            {t(ACTION_LINKS[mission.id].label)}
          </Link>
          {onSimulate && ACTION_LINKS[mission.id].label === 'adv.go.cazar' && (
            <button type="button" onClick={onSimulate} className="rounded-full border-2 border-dashed border-[#29A5AA] px-3 py-1 text-caption font-bold text-[#0B4F52] active:scale-95">
              {t('adv.test.simulate')}
            </button>
          )}
        </div>
      )}
      {ready && (
        <span className="adv-shine shrink-0 rounded-full">
          <AdventureButton onClick={() => onClaim(mission)}>{t('adv.missions.claim')}</AdventureButton>
        </span>
      )}
      {justClaimed && <ClaimBurst xp={mission.xp} />}
    </div>
  )
}

const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315]

/** Estallido al recoger una misión: halo dorado, ocho chispas y «+XP» que sube. */
function ClaimBurst({ xp }: { xp: number }) {
  return (
    <div aria-hidden="true" className="adv-fx pointer-events-none absolute inset-0 z-10">
      <span
        className="absolute left-[22px] top-1/2 -ml-10 -mt-10 size-20 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,226,150,0.95) 0%, rgba(242,182,109,0.55) 40%, transparent 70%)', animation: 'adv-burst 0.9s ease-out forwards' }}
      />
      {SPARKS.map((angle, i) => (
        <span
          key={angle}
          className="absolute left-[22px] top-1/2 -ml-1 -mt-1 size-2 rounded-full"
          style={{ background: i % 2 ? '#F2B66D' : '#29A5AA', ['--a' as string]: `${angle}deg`, animation: `adv-spark 0.9s ${i * 0.03}s ease-out forwards`, opacity: 0 }}
        />
      ))}
      <span
        className="absolute left-1/2 top-0 rounded-full bg-[#F2B66D] px-3 py-1 font-display text-small font-bold text-[#5A2E0B] shadow-raised"
        style={{ animation: 'adv-rise 1.5s ease-out forwards', opacity: 0 }}
      >
        +{xp} XP
      </span>
    </div>
  )
}
