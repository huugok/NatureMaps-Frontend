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

/** Remolinos de viento que rodean la foto con el marco «Viento veloz». */
function WindSwirls({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <path d="M6 22 H38 a9 9 0 1 0 -9 -9" fill="none" stroke="#D9822B" strokeWidth="4" strokeLinecap="round" />
      <path d="M14 36 H48 a8 8 0 1 1 -8 8" fill="none" stroke="#F2B66D" strokeWidth="4" strokeLinecap="round" />
      <path d="M4 50 H26 a6 6 0 1 0 -6 -6" fill="none" stroke="#F7D9A8" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

/** Hoja prensada y florecilla del marco «Herbario». */
function HerbariumSprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <path d="M10 56 C14 36 28 20 52 10" fill="none" stroke="#6B4F26" strokeWidth="2.5" strokeLinecap="round" />
      {[0, 1, 2, 3].map((i) => {
        const x = 16 + i * 9
        const y = 50 - i * 10
        return (
          <g key={i}>
            <ellipse cx={x + 6} cy={y - 5} rx="7" ry="3.6" transform={`rotate(-40 ${x + 6} ${y - 5})`} fill="#8FB36B" stroke="#4E6B2F" strokeWidth="1" />
            <ellipse cx={x - 5} cy={y + 2} rx="6" ry="3.2" transform={`rotate(35 ${x - 5} ${y + 2})`} fill="#B5CD8A" stroke="#4E6B2F" strokeWidth="1" />
          </g>
        )
      })}
      <circle cx="52" cy="10" r="5.5" fill="#E9B8C9" stroke="#A8607C" strokeWidth="1.2" />
      <circle cx="52" cy="10" r="2" fill="#F6D96B" />
    </svg>
  )
}

/** Corona de ramas de secuoya que rodea la parte alta de la foto con el marco «Corona de secuoya». */
function SequoiaCrown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 50" aria-hidden="true" className={className}>
      <path d="M6 46 C14 14 86 14 94 46" fill="none" stroke="#5B3A22" strokeWidth="3" strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
        const a = Math.PI * (0.06 + i * 0.111)
        const x = 50 - Math.cos(a) * 44
        const y = 46 - Math.sin(a) * 30
        const out = (a - Math.PI / 2) * 40
        return (
          <g key={i} transform={`rotate(${out} ${x} ${y})`}>
            <path d={`M${x} ${y} l -4 -12 M${x} ${y} l 0 -14 M${x} ${y} l 4 -12`} stroke="#2F6B3A" strokeWidth="3.4" strokeLinecap="round" />
          </g>
        )
      })}
      <circle cx="50" cy="12" r="4" fill="#C0473F" stroke="#7A2E1F" strokeWidth="1.2" />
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
      {frame === 'viento-veloz' && (
        <WindSwirls className="pointer-events-none absolute -top-3 -right-5 size-12 drop-shadow" />
      )}
      {frame === 'herbario' && (
        <HerbariumSprig className="pointer-events-none absolute -bottom-3 -left-5 size-12 -scale-x-100 drop-shadow" />
      )}
      {frame === 'corona-de-secuoya' && (
        <SequoiaCrown className="pointer-events-none absolute -top-5 left-1/2 h-1/2 w-[120%] -translate-x-1/2 drop-shadow" />
      )}
    </div>
  )
}
