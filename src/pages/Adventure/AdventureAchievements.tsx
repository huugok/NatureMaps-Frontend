import { Award, Lock } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { Achievement, AchievementCategory } from '../../services/adventure'
import { AdventureButton, AdventureDialog, AdventureError, AdventureShell, AdventureLoading } from './AdventureShell'
import { useAdventureState } from './adventureState'
import { ACHIEVEMENT_COLORS, ACTION_LINKS, achievementName, rewardName, FROM_ADVENTURE } from './names'

const CATEGORIES: AchievementCategory[] = ['exploracion', 'distancia', 'coleccion', 'constancia']

/** Mis logros (pantalla 7): por categoría, con su progreso y la recompensa de cada uno. */
export function AdventureAchievements() {
  const { t, lang } = useApp()
  const { state, error, reload } = useAdventureState()
  const [open, setOpen] = useState<Achievement | null>(null)
  const navigate = useNavigate()

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (state && !state.profile) return <Navigate to="/aventura/datos" replace />
  const form = state?.profile?.titleForm ?? 'neutro'
  const unlocked = state?.achievements.filter((a) => a.unlocked).length ?? 0

  return (
    <AdventureShell title={t('adv.ach.title')} back="/aventura/juego" background={state?.profile?.applied.background}>
      {error !== null && <AdventureError onRetry={reload} />}
      {!state && error === null && <AdventureLoading rows={3} />}
      {state && (
        <>
          <p className="auth-vignette font-bold">{t('adv.ach.count', { unlocked, total: state.achievements.length })}</p>
          {CATEGORIES.map((category) => (
            <section key={category} className="adv-glass rounded-card p-4">
              <h2 className="mb-3 font-bold">{t(`adv.ach.${category}`)}</h2>
              <ul className="grid grid-cols-3 gap-3">
                {state.achievements.filter((a) => a.category === category).map((a) => {
                  const [strong, soft] = ACHIEVEMENT_COLORS[a.id] ?? ['#2E7D4F', '#6CC08B']
                  return (
                    <li key={a.id}>
                      <button type="button" onClick={() => setOpen(a)} className="flex w-full flex-col items-center gap-1.5 text-center active:scale-95">
                        <span
                          className="grid size-16 place-items-center rounded-full"
                          style={{ background: a.unlocked ? `linear-gradient(135deg, ${soft}, ${strong})` : 'radial-gradient(circle, #F4FAF8 60%, #C1E1DD 62%)' }}
                        >
                          {a.unlocked ? <Award size={28} aria-hidden="true" /> : <Lock size={20} aria-hidden="true" className="opacity-70" />}
                        </span>
                        <span className={`text-small font-bold leading-tight ${a.unlocked ? '' : 'opacity-75'}`}>{achievementName(a.id, lang, form)}</span>
                        <span className="text-caption opacity-90">{a.pending ? t('adv.pending.title') : `${a.progress}/${a.goal}`}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </>
      )}
      {open && (
        <AdventureDialog
          title={achievementName(open.id, lang, form)}
          onClose={() => setOpen(null)}
          actions={
            <>
              {!open.unlocked && !open.pending && ACTION_LINKS[open.id] && (
                <AdventureButton variant="accent" onClick={() => navigate(ACTION_LINKS[open.id].to, { state: FROM_ADVENTURE })}>{t(ACTION_LINKS[open.id].label)}</AdventureButton>
              )}
              <AdventureButton variant="plain" onClick={() => setOpen(null)}>{t('adv.ach.close')}</AdventureButton>
            </>
          }
        >
          <p>{t(`adv.ach.desc.${open.id}` as Parameters<typeof t>[0])}</p>
          <p className="font-bold">
            {open.pending ? t('adv.missions.soon') : open.unlocked ? t('adv.ach.unlocked') : `${open.progress}/${open.goal}`}
          </p>
          <p className="rounded-full bg-accent-soft px-3 py-1.5 font-bold text-accent">
            {open.unlocked ? t('adv.ach.reward') : t('adv.ach.onUnlock')} {rewardName(open.reward, lang, form)}
          </p>
        </AdventureDialog>
      )}
    </AdventureShell>
  )
}
