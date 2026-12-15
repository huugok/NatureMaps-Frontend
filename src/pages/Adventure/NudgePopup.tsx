import { Award, BookOpen, Compass, Gift, MapPin, Star } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { TitleForm } from '../../services/adventure'
import { FROM_ADVENTURE, achievementName, formText } from './names'
import type { Nudge } from './nudges'

type Key = Parameters<ReturnType<typeof useApp>['t']>[0]

const STYLE = {
  nearby: { icon: MapPin, band: '#FBE7CF', ink: '#B5651D' },
  claim: { icon: Gift, band: '#FFF0C7', ink: '#A0701A' },
  almost: { icon: Award, band: '#E3F4D6', ink: '#2E7D4F' },
  mission: { icon: Star, band: '#D7F2EE', ink: '#0B787C' },
  explore: { icon: BookOpen, band: '#DCEFF6', ink: '#1C6F8A' },
} as const

/** Pop-up que invita a hacer algo concreto ahora (diseño «Planta cerca»). */
export function NudgePopup({ nudge, form, onClose }: { nudge: Nudge; form: TitleForm; onClose: () => void }) {
  const { t, lang } = useApp()
  const navigate = useNavigate()
  const primary = useRef<HTMLButtonElement>(null)
  const { icon: Icon, band, ink } = STYLE[nudge.kind]

  useEffect(() => {
    primary.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const mission = (id: string) => t(`adv.mission.${id}` as Key)
  const text = (() => {
    switch (nudge.kind) {
      case 'nearby':
        return {
          chip: t('adv.nudge.nearby.chip', { distance: nudge.nearby.distance }),
          title: t('adv.nudge.nearby.title'),
          desc: t('adv.nudge.nearby.desc', { name: nudge.nearby.name, distance: nudge.nearby.distance, direction: t(`adv.dir.${nudge.nearby.direction}` as Key) }),
          cta: t('adv.nudge.nearby.cta'),
        }
      case 'claim':
        return { chip: `+${nudge.xp} XP`, title: t('adv.nudge.claim.title'), desc: t('adv.nudge.claim.desc', { mission: mission(nudge.mission) }), cta: t('adv.nudge.claim.cta') }
      case 'almost':
        return {
          chip: t('adv.nudge.almost.chip', { left: nudge.left }),
          title: t('adv.nudge.almost.title'),
          desc: t('adv.nudge.almost.desc', { name: achievementName(nudge.achievement, lang, form), left: nudge.left }),
          cta: t('adv.nudge.go'),
        }
      case 'mission':
        return {
          chip: `${nudge.progress}/${nudge.goal}`,
          title: nudge.period === 'aventurero' ? formText('nudgeAventurero', lang, form) : t(`adv.nudge.mission.${nudge.period}` as Key),
          desc: t('adv.nudge.mission.desc', { mission: mission(nudge.mission) }),
          cta: t('adv.nudge.go'),
        }
      case 'explore':
        return { chip: null, title: t('adv.nudge.explore.title'), desc: t('adv.nudge.explore.desc'), cta: t('adv.go.descubre') }
    }
  })()

  return (
    <div className="fixed inset-0 z-[1285] grid place-items-center px-6">
      <div aria-hidden="true" className="absolute inset-0 bg-[#0B4F52]/35 motion-safe:animate-[adv-fade_0.25s_ease-out]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="adv-nudge-title"
        className="relative w-full max-w-[300px] overflow-hidden rounded-[32px] bg-white text-[#12393A] shadow-float motion-safe:animate-[adv-pop_0.4s_cubic-bezier(.2,1.4,.4,1)]">
        <div aria-hidden="true" className="relative grid h-32 place-items-center" style={{ background: band }}>
          <span className="grid size-20 place-items-center rounded-full bg-white/70 motion-safe:animate-[adv-bob_2.2s_ease-in-out_infinite]" style={{ color: ink }}>
            <Icon size={40} />
          </span>
          {nudge.kind === 'nearby' && (
            <Compass size={26} className="absolute top-3 right-4 opacity-60" style={{ color: ink }} />
          )}
        </div>
        <div className="flex flex-col gap-2 px-5 pt-4 pb-5">
          {text.chip && <span className="self-start rounded-full bg-[#B5F0E8] px-2.5 py-0.5 text-caption font-bold text-[#0B4F52]">{text.chip}</span>}
          <h2 id="adv-nudge-title" className="font-display text-[24px] leading-tight">{text.title}</h2>
          <p className="text-small">{text.desc}</p>
          <button ref={primary} type="button"
            onClick={() => { onClose(); navigate(nudge.to, { state: FROM_ADVENTURE }) }}
            className="mt-2 min-h-12 rounded-full bg-[#29A5AA] px-6 font-bold text-white shadow-raised active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0B787C]/40">
            {text.cta}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 self-center px-4 font-bold text-[#0B787C]">{t('adv.nudge.later')}</button>
        </div>
      </div>
    </div>
  )
}
