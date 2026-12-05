import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useApp } from '../../context/useApp'

export type LegalDoc = 'terms' | 'privacy'

export interface LegalSheetProps {
  doc: LegalDoc
  onClose: () => void
}

const KEYS = {
  terms: { title: 'legal.terms.title', body: 'legal.terms.body' },
  privacy: { title: 'legal.privacy.title', body: 'legal.privacy.body' },
} as const

/**
 * Condiciones de uso o política de privacidad en una hoja sobre el registro: se leen sin
 * salir del formulario, así no se pierde lo ya escrito. Se cierra con «Cerrar» o Escape
 * y devuelve el foco al botón que la abrió.
 */
export function LegalSheet({ doc, onClose }: LegalSheetProps) {
  const { t } = useApp()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus()
    }
  }, [onClose])

  const paragraphs = t(KEYS[doc].body).split('\n\n')
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[85%] w-full max-w-[430px] flex-col rounded-t-[28px] bg-white text-ink shadow-float"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-black/10 px-6 pt-5 pb-4">
          <div className="flex flex-1 flex-col gap-1">
            <h2 id={titleId} className="text-[22px] leading-tight font-bold text-catalog-dark">
              {t(KEYS[doc].title)}
            </h2>
            <p className="self-start rounded-full bg-catalog-soft px-3 py-0.5 text-[13px] font-bold text-catalog-dark">
              {t('legal.draft')}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('legal.close')}
            className="grid size-12 shrink-0 place-items-center rounded-full transition hover:bg-catalog-soft focus-visible:ring-2 focus-visible:ring-catalog-dark"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5 text-[16px] leading-relaxed">
          {paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </div>
    </div>
  )
}
