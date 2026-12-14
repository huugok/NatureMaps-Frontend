import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { TopicPhoto } from './topicPhotos'

interface DiscoverHeroProps {
  title: string
  subtitle?: string
  /** Filtros u otros controles bajo el título. */
  children?: ReactNode
  photo: TopicPhoto
}

/**
 * Cabecera de Descubre València con el mismo aire que el Inicio: aurora turquesa, título claro,
 * botón de cristal y una foto real que asoma sobre el degradado.
 */
export function DiscoverHero({ title, subtitle, children, photo }: DiscoverHeroProps) {
  const { t } = useApp()
  const navigate = useNavigate()
  return (
    <>
      <header className="home-hero flex shrink-0 flex-col px-4 pb-12 pt-[calc(env(safe-area-inset-top)+var(--app-top-inset)+1rem)] text-on-accent">
        <div aria-hidden="true" className="home-hero-fade" />
        <button
          type="button"
          aria-label={t('common.back')}
          onClick={() => navigate(-1)}
          className="hero-glass grid size-11 place-items-center rounded-full outline-none transition-transform focus-visible:ring-2 focus-visible:ring-on-accent active:scale-95"
        >
          <ArrowLeft size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <h1 className={`mt-5 max-w-[340px] font-display font-light leading-[1.1] tracking-[-0.01em] text-balance ${title.length > 28 ? 'text-[28px]' : 'text-[34px]'}`}>{title}</h1>
        {subtitle && <p className="mt-2 max-w-[320px] text-small text-on-accent/90 text-pretty">{subtitle}</p>}
        {children}
      </header>
      <figure className="relative z-10 -mt-8 mx-4 overflow-hidden rounded-panel shadow-raised ring-1 ring-black/5">
        <img src={photo.src} alt="" className="h-44 w-full object-cover" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
        <figcaption className="absolute bottom-2 left-3 text-caption text-white/90">{photo.credit}</figcaption>
      </figure>
    </>
  )
}
