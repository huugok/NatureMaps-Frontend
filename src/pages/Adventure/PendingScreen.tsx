import { Hourglass } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AdventureButton, AdventureShell } from './AdventureShell'

export interface PendingScreenProps {
  /** Título de la pantalla que aún no existe (por defecto, «Mi colección»). */
  title?: string
}

/**
 * Pantalla de relleno para lo que depende de la caza de especies (NM-29), que llega en su
 * propia rama: así los enlaces del modo aventura ya llevan a algún sitio.
 */
export function PendingScreen({ title }: PendingScreenProps) {
  const { t } = useApp()
  const navigate = useNavigate()
  return (
    <AdventureShell title={title ?? t('adv.home.collection')} back="/aventura/juego">
      <div className="adv-glass mt-8 flex flex-col items-center gap-4 rounded-card p-6 text-center">
        <Hourglass size={40} aria-hidden="true" />
        <h2 className="font-display text-heading">{t('adv.pending.title')}</h2>
        <p className="text-pretty">{t('adv.pending.desc')}</p>
        <AdventureButton onClick={() => navigate('/aventura/juego')}>{t('adv.pending.back')}</AdventureButton>
      </div>
    </AdventureShell>
  )
}
