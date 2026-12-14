// Rareza de una planta en València: cuantos menos ejemplares hay en el inventario del
// Ayuntamiento, más rara es. Se reparte en tres tramos con el mismo número de especies.

export type Rarity = 'comun' | 'poco-comun' | 'rara'

/** `locations` de la especie frente a las de todas las del catálogo. */
export function rarityOf(locations: number, all: number[]): Rarity {
  if (all.length < 3) return 'comun'
  const sorted = [...all].sort((a, b) => a - b)
  const low = sorted[Math.floor(sorted.length / 3) - 1] ?? sorted[0]
  const mid = sorted[Math.floor((sorted.length * 2) / 3) - 1] ?? sorted[sorted.length - 1]
  if (locations <= low) return 'rara'
  if (locations <= mid) return 'poco-comun'
  return 'comun'
}

/** Estrellas de la carta: más estrellas, más rara. */
export const RARITY_STARS: Record<Rarity, number> = { comun: 1, 'poco-comun': 2, rara: 3 }
