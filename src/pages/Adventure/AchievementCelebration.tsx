import { Award, Gift, TrendingUp } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { TitleForm } from '../../services/adventure'
import type { Celebration } from './adventureState'
import { playAchievementSound, startAchievementShimmer } from './music'
import { ACHIEVEMENT_COLORS, FROM_ADVENTURE, achievementName, rewardName } from './names'

const LEAVES = [
  { left: '8%', delay: '0s', duration: '3.4s', size: 18, color: '#6CC08B' },
  { left: '22%', delay: '0.9s', duration: '4.2s', size: 14, color: '#F2B66D' },
  { left: '41%', delay: '0.3s', duration: '3.8s', size: 20, color: '#8CCB6E' },
  { left: '63%', delay: '1.4s', duration: '4.4s', size: 16, color: '#EBC970' },
  { left: '79%', delay: '0.6s', duration: '3.6s', size: 19, color: '#6CC08B' },
  { left: '90%', delay: '1.8s', duration: '4s', size: 13, color: '#F59A6D' },
]
const SPARKS = [
  { top: '6%', left: '18%', delay: '0s' },
  { top: '14%', left: '82%', delay: '0.5s' },
  { top: '70%', left: '6%', delay: '0.9s' },
  { top: '80%', left: '88%', delay: '0.3s' },
  { top: '42%', left: '96%', delay: '1.2s' },
  { top: '36%', left: '0%', delay: '0.7s' },
]

/**
 * Pantalla de celebración de un logro: medalla con halo de luz que gira, destellos y hojas
 * cayendo. Si en la misma acción se sube de nivel o se gana un premio, también lo dice.
 * Con «reducir movimiento» se ve igual pero quieta.
 */
export function AchievementCelebration({ items, form, onClose }: { items: Celebration[]; form: TitleForm; onClose: () => void }) {
  const { t, lang } = useApp()
  const navigate = useNavigate()
  const primary = useRef<HTMLButtonElement>(null)
  const achievements = items.filter((i) => i.kind === 'achievement')
  const level = items.find((i) => i.kind === 'level')
  const rewards = items.filter((i) => i.kind === 'reward')

  // Medio segundo después, para no pisar el sonido de recoger una misión. La pantalla se queda abierta
  // y los destellos siguen sonando hasta que la jugadora la cierra.
  useEffect(() => {
    playAchievementSound(0.5)
    return startAchievementShimmer()
  }, [])

  useEffect(() => {
    primary.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const first = achievements[0]
  if (!first || first.kind !== 'achievement') return null
  const [strong, soft] = ACHIEVEMENT_COLORS[first.id] ?? ['#2E7D4F', '#6CC08B']
  const name = achievementName(first.id, lang, form)

  return (
    <div className="fixed inset-0 z-[1290] grid place-items-center overflow-hidden px-6">
      <div aria-hidden="true" className="absolute inset-0 bg-[#0B4F52]/60 motion-safe:animate-[adv-fade_0.3s_ease-out]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {LEAVES.map((leaf, i) => (
          <svg key={i} viewBox="0 0 24 24" width={leaf.size} height={leaf.size} className="absolute -top-6 motion-safe:animate-[adv-fall_linear_infinite] motion-reduce:hidden"
            style={{ left: leaf.left, animationDelay: leaf.delay, animationDuration: leaf.duration }}>
            <path d="M12 2C5 7 3 14 6 22c9-3 13-10 6-20z" fill={leaf.color} />
          </svg>
        ))}
      </div>

      <div role="dialog" aria-modal="true" aria-labelledby="adv-celebrate-name"
        className="relative w-full max-w-[320px] rounded-[32px] bg-white px-6 pt-8 pb-6 text-center text-[#12393A] shadow-float motion-safe:animate-[adv-pop_0.45s_cubic-bezier(.2,1.4,.4,1)]">
        <div className="relative mx-auto grid size-44 place-items-center">
          <span aria-hidden="true" className="absolute inset-0 rounded-full opacity-80 blur-[2px] motion-safe:animate-[adv-spin_9s_linear_infinite]"
            style={{ background: `repeating-conic-gradient(from 0deg, ${soft}99 0deg 12deg, transparent 12deg 30deg)` }} />
          <span aria-hidden="true" className="absolute inset-5 rounded-full motion-safe:animate-[adv-glow_2.4s_ease-in-out_infinite]"
            style={{ background: `radial-gradient(circle, ${soft} 0%, ${soft}55 55%, transparent 72%)` }} />
          {SPARKS.map((spark, i) => (
            <span key={i} aria-hidden="true" className="absolute size-2 rounded-full bg-[#FFE08A] motion-safe:animate-[adv-twinkle_1.6s_ease-in-out_infinite]"
              style={{ top: spark.top, left: spark.left, animationDelay: spark.delay }} />
          ))}
          <span className="relative grid size-28 place-items-center rounded-full text-white shadow-[0_10px_24px_rgba(11,79,82,0.35)] ring-4 ring-white"
            style={{ background: `linear-gradient(135deg, ${soft}, ${strong})` }}>
            <Award size={52} aria-hidden="true" />
          </span>
        </div>

        <p className="mt-4 text-caption font-bold tracking-[0.12em] text-[#0B787C] uppercase">{t('adv.celebrate.title')}</p>
        <h2 id="adv-celebrate-name" className="mt-1 font-display text-[28px] leading-tight">{name}</h2>
        <p className="mt-2 text-body">{t(`adv.ach.desc.${first.id}` as Parameters<typeof t>[0])}</p>

        {(level || rewards.length > 0 || achievements.length > 1) && (
          <ul className="mt-4 flex flex-col gap-2 text-left">
            {level?.kind === 'level' && (
              <li className="flex items-center gap-2 rounded-full bg-[#E6F6F3] px-3 py-2 text-small font-bold text-[#0B4F52]">
                <TrendingUp size={16} aria-hidden="true" />{t('adv.celebrate.level', { level: level.level })}
              </li>
            )}
            {rewards.map((r) => r.kind === 'reward' && (
              <li key={r.id} className="flex items-center gap-2 rounded-full bg-[#FFF3DA] px-3 py-2 text-small font-bold text-[#7A4F12]">
                <Gift size={16} aria-hidden="true" />{t('adv.celebrate.reward', { name: rewardName(r.id, lang, form) })}
              </li>
            ))}
            {achievements.length > 1 && (
              <li className="px-3 text-small font-bold text-[#0B787C]">{t('adv.celebrate.moreAch', { n: achievements.length - 1 })}</li>
            )}
          </ul>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <button ref={primary} type="button"
            onClick={() => { onClose(); navigate('/aventura/logros', { state: FROM_ADVENTURE }) }}
            className="min-h-12 rounded-full bg-[#29A5AA] px-6 font-bold text-white shadow-raised active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B787C]/40">
            {t('adv.celebrate.see')}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 font-bold text-[#0B787C]">{t('adv.celebrate.continue')}</button>
        </div>
      </div>
    </div>
  )
}
