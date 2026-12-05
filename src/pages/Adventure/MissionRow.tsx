import { BookOpen, Leaf, Lock, Route, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { Mission } from '../../services/adventure'
import { AdventureButton } from './AdventureShell'
import { ACTION_LINKS, FROM_ADVENTURE } from './names'

const MISSION_ICONS = { leaf: Leaf, star: Star, route: Route, book: BookOpen }

/** Fila de misión: icono, nombre, progreso y botón de recoger si está completada. */
export function MissionRow({ mission, onClaim, dark = false }: { mission: Mission; onClaim: (m: Mission) => void; dark?: boolean }) {
  const { t } = useApp()
  const Icon = mission.pending || (mission.progress === 0 && !mission.completed) ? Lock : MISSION_ICONS[mission.icon]
  const locked = mission.pending || mission.progress === 0
  const percent = Math.round((mission.progress / mission.goal) * 100)
  return (
    <div className={`flex items-center gap-3 ${locked && !dark ? 'opacity-75' : ''}`}>
      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${locked ? 'bg-[#12393A]/5' : 'bg-[#E6F6F3]'}`}>
        <Icon size={20} aria-hidden="true" />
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
        </p>
      </div>
      {!mission.completed && !mission.pending && ACTION_LINKS[mission.id] && (
        <Link to={ACTION_LINKS[mission.id].to} state={FROM_ADVENTURE} className="shrink-0 rounded-full bg-[#E6F6F3] px-3 py-2 text-caption font-bold text-[#0B4F52] hover:bg-[#D4EFEA]">
          {t(ACTION_LINKS[mission.id].label)}
        </Link>
      )}
      {mission.completed && !mission.claimed && (
        <AdventureButton onClick={() => onClaim(mission)}>{t('adv.missions.claim')}</AdventureButton>
      )}
    </div>
  )
}
