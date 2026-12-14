import { Leaf, Star } from 'lucide-react'
import { RARITY_STARS } from './rarity'
import type { Rarity } from './rarity'

/**
 * Carta botánica de una planta cazada: la foto en un marco de papel antiguo cuyo borde brilla
 * más cuanto más rara es la planta en València (el brillo se anima solo si se permite el movimiento).
 */
export function BotanicalCard({ name, photo, rarity, rarityLabel }: { name: string; photo: string | null; rarity: Rarity; rarityLabel: string }) {
  return (
    <figure className="botanic-card" data-rarity={rarity}>
      <div className="botanic-card-inner">
        <div className="botanic-card-photo">
          {photo
            ? <img src={photo} alt="" className="size-full object-cover" />
            : <Leaf size={44} aria-hidden="true" className="text-[#2E7D4F]" />}
        </div>
        <figcaption className="flex flex-col items-center gap-1 pt-2">
          <span className="font-display text-heading text-[#3B2F1E] text-balance">{name}</span>
          <span className="flex items-center gap-1 text-caption font-bold uppercase tracking-wide text-[#6B5A3A]">
            <span className="flex" aria-hidden="true">
              {Array.from({ length: RARITY_STARS[rarity] }, (_, i) => <Star key={i} size={12} fill="currentColor" strokeWidth={0} />)}
            </span>
            {rarityLabel}
          </span>
        </figcaption>
      </div>
    </figure>
  )
}
