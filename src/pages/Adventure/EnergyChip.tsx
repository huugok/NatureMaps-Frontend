import { Zap } from 'lucide-react'
import { useApp } from '../../context/useApp'
import type { Energy } from '../../services/adventure'

/** Energía del día (5 cazas, se recarga a medianoche). */
export function EnergyChip({ energy }: { energy: Energy }) {
  const { t } = useApp()
  return (
    <span
      role="img"
      aria-label={t('adv.energy.aria', { left: energy.left, max: energy.max })}
      title={t('adv.energy.hint')}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-bold ${energy.left > 0 ? 'bg-white text-[oklch(0.42_0.09_198)]' : 'bg-white/20'}`}
    >
      <Zap size={14} aria-hidden="true" />
      {t('adv.energy', { left: energy.left, max: energy.max })}
    </span>
  )
}
