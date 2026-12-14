import { describe, expect, it } from 'vitest'
import { rarityOf } from './rarity'

describe('rarityOf', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  it('las especies con menos ejemplares son las raras', () => {
    expect(rarityOf(1, all)).toBe('rara')
    expect(rarityOf(3, all)).toBe('rara')
    expect(rarityOf(5, all)).toBe('poco-comun')
    expect(rarityOf(9, all)).toBe('comun')
  })
  it('con pocos datos todas cuentan como comunes', () => {
    expect(rarityOf(1, [1, 2])).toBe('comun')
  })
})
