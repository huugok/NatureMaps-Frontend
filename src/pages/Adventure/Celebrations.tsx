import { Award, Gift, TrendingUp } from 'lucide-react'
import { useEffect } from 'react'
import { useApp } from '../../context/useApp'
import type { TitleForm } from '../../services/adventure'
import type { Celebration } from './adventureState'
import { achievementName, rewardName } from './names'

const ICONS = { achievement: Award, level: TrendingUp, reward: Gift }
/** Más avisos a la vez taparían la pantalla: el resto se resume en una línea. */
const MAX_VISIBLE = 3

/** Avisos de lo ganado (logro nuevo, subida de nivel, premio). Se cierran solos a los 5 s. */
export function CelebrationToast({ items, form, onDone }: { items: Celebration[]; form: TitleForm; onDone: () => void }) {
  const { t, lang } = useApp()

  useEffect(() => {
    if (items.length === 0) return
    const timer = window.setTimeout(onDone, 5000)
    return () => window.clearTimeout(timer)
  }, [items, onDone])

  if (items.length === 0) return null
  return (
    <ul role="status" className="flex flex-col gap-2">
      {items.slice(0, MAX_VISIBLE).map((item, index) => {
        const Icon = ICONS[item.kind]
        const text = item.kind === 'achievement'
          ? t('adv.ach.new', { name: achievementName(item.id, lang, form) })
          : item.kind === 'level'
            ? t('adv.celebrate.level', { level: item.level })
            : t('adv.celebrate.reward', { name: rewardName(item.id, lang, form) })
        return (
          <li key={index} className="flex items-center gap-3 rounded-full bg-white px-4 py-2 font-bold text-[#0B4F52] shadow-raised motion-safe:animate-[adv-pop_0.35s_ease-out]">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#29A5AA] text-white"><Icon size={16} aria-hidden="true" /></span>
            {text}
          </li>
        )
      })}
      {items.length > MAX_VISIBLE && (
        <li className="self-center rounded-full bg-white px-4 py-1 text-small font-bold text-[#0B4F52] shadow-raised">
          {t('adv.celebrate.more', { n: items.length - MAX_VISIBLE })}
        </li>
      )}
    </ul>
  )
}
