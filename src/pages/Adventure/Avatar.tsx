import { Camera } from 'lucide-react'
import { useRef } from 'react'
import type { ChangeEvent } from 'react'
import { FRAME_STYLES } from './names'

/** Hoja de palmera propia (SVG) que asoma por encima de la foto con el marco «Hojas de palmera». */
function PalmLeaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <path d="M6 58 C20 44 34 30 58 8" fill="none" stroke="#2E5E2E" strokeWidth="2.5" strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const t = 0.18 + i * 0.11
        const x = 6 + 52 * t
        const y = 58 - 50 * t
        const length = 16 - i * 1.2
        return (
          <g key={i}>
            <path d={`M${x} ${y} q ${-length * 0.2} ${-length * 0.9} ${-length * 0.55} ${-length * 1.05}`} fill="none" stroke="#4E9A4A" strokeWidth="3.2" strokeLinecap="round" />
            <path d={`M${x} ${y} q ${length * 0.9} ${length * 0.15} ${length * 1.05} ${length * 0.5}`} fill="none" stroke="#6CC08B" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        )
      })}
    </svg>
  )
}

export interface AvatarProps {
  name: string
  /** Marco aplicado (id de premio) o null. */
  frame: string | null
  size?: number
  /** Foto elegida (data URL) o null para la inicial. */
  photo?: string | null
  /** Si se pasa, tocar la foto abre el selector de imágenes. */
  onPickPhoto?: (file: File) => void
  pickLabel?: string
}

/** Foto del jugador (su inicial) con el marco que tenga aplicado. */
export function Avatar({ name, frame, size = 72, photo = null, onPickPhoto, pickLabel }: AvatarProps) {
  const ring = frame ? FRAME_STYLES[frame] : undefined
  const initial = name.trim().charAt(0).toUpperCase() || '?'
  const input = useRef<HTMLInputElement>(null)
  const picture = (
    <div className="size-full rounded-full p-[4px]" style={{ background: ring ?? 'rgb(255 255 255 / 0.35)' }}>
      {photo
        ? <img src={photo} alt="" className="size-full rounded-full object-cover" />
        : <div className="grid size-full place-items-center rounded-full bg-[oklch(0.5_0.09_198)] font-display text-[28px] text-white">{initial}</div>}
    </div>
  )
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file && onPickPhoto) onPickPhoto(file)
    event.target.value = ''
  }
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} data-frame={frame ?? 'none'}>
      {onPickPhoto ? (
        <>
          <button type="button" onClick={() => input.current?.click()} aria-label={pickLabel} className="group relative size-full rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]">
            {picture}
            <span aria-hidden="true" className="absolute right-0 bottom-0 grid size-6 place-items-center rounded-full bg-white text-[oklch(0.42_0.09_198)] shadow-raised">
              <Camera size={14} />
            </span>
          </button>
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={onChange} data-testid="avatar-input" />
        </>
      ) : picture}
      {frame === 'hojas-de-palmera' && (
        <PalmLeaf className="pointer-events-none absolute -top-4 -right-3 size-11 rotate-12 drop-shadow" />
      )}
    </div>
  )
}
