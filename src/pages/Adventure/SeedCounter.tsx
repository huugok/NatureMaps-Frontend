import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { currentAdventureState, subscribeAdventureState } from './adventureState'

/** Semilla dorada con brillo; el naranja vivo contrasta con el verde y el turquesa del modo. */
function SeedIcon({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size}>
      <path d="M16 3 C25 10 27 19 16 29 C5 19 7 10 16 3Z" fill="#FF8A00" stroke="#FFD27A" strokeWidth="1.6" />
      <path d="M16 8 C16 14 16 20 16 25" stroke="#FFE9B8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M16 15 C12 14 11 12 10.5 10.5 M16 18 C20 17 21 15 21.5 13.5" stroke="#FFE9B8" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/** En el inicio: desplazamiento a la izquierda de los botones de perfil y ajustes (y el de música si hay melodía aplicada). */
const BASE_RIGHT = 120
const MELODY_EXTRA = 52

/**
 * Contador de semillas fijo en la esquina superior, a la izquierda del panel de usuario, en todas las pantallas del
 * modo. Translúcido con halo brillante; el número sube contando cuando se abre un sobre, late al gastar semillas y
 * avisa (halo rojizo y «pocas») cuando no llegan para una caza.
 */
export function SeedCounter() {
  const { t } = useApp()
  const navigate = useNavigate()
  const home = useLocation().pathname === '/aventura/juego'
  const state = useSyncExternalStore(subscribeAdventureState, currentAdventureState)
  const seeds = state?.seeds
  const total = seeds?.seeds ?? 0
  const [shown, setShown] = useState(total)
  const [effect, setEffect] = useState<'gain' | 'spend' | null>(null)
  const [delta, setDelta] = useState(0)
  const previous = useRef<number | null>(null)

  useEffect(() => {
    if (!seeds?.unlocked) return
    const before = previous.current
    previous.current = total
    if (before === null || before === total) { setShown(total); return }
    setDelta(total - before)
    setEffect(total > before ? 'gain' : 'spend')
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const steps = reduced ? 1 : Math.min(24, Math.abs(total - before) * 4)
    const timer = window.setInterval(() => {
      frame++
      setShown(Math.round(before + ((total - before) * frame) / steps))
      if (frame >= steps) window.clearInterval(timer)
    }, 45)
    const done = window.setTimeout(() => setEffect(null), 1400)
    return () => { window.clearInterval(timer); window.clearTimeout(done) }
  }, [total, seeds?.unlocked])

  if (!seeds?.unlocked) return null
  const low = total < seeds.perHunt
  // En el inicio queda a la izquierda del panel de usuario; en el resto de pantallas, donde no hay panel, va a la esquina.
  const right = home ? BASE_RIGHT + (state?.profile?.applied.melody ? MELODY_EXTRA : 0) : 16
  return (
    <button
      type="button"
      onClick={() => navigate('/aventura/juego')}
      aria-label={low ? t('adv.seedhud.low', { n: total, need: seeds.perHunt }) : t('adv.seedhud.label', { n: total })}
      style={{ right }}
      className={`adv-seedhud fixed top-[calc(20px+var(--app-top-inset)+env(safe-area-inset-top,0px))] z-[1100] flex h-11 items-center gap-1.5 rounded-full px-3 font-display text-heading text-[#5A2A00] active:scale-95 ${low ? 'adv-seedhud--low' : ''} ${effect ? `adv-seedhud--${effect}` : ''}`}
    >
      <SeedIcon />
      <span aria-hidden="true" className="min-w-[1ch] tabular-nums">{shown}</span>
      {effect && <span aria-hidden="true" className="adv-seedhud__delta absolute -bottom-5 left-1/2 text-small font-bold">{delta > 0 ? `+${delta}` : delta}</span>}
      {low && <span aria-hidden="true" className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#E5484D] text-[10px] font-bold text-white">!</span>}
    </button>
  )
}
