import { describe, expect, it } from 'vitest'
import { formText } from './names'

describe('formText', () => {
  it('nombra a la jugadora según el género elegido', () => {
    expect(formText('profile', 'es', 'ella')).toBe('Tu perfil de jugadora')
    expect(formText('profile', 'es', 'el')).toBe('Tu perfil de jugador')
    expect(formText('profile', 'es', 'neutro')).toBe('Tu perfil de juego')
  })

  it('cambia también las misiones y las frases de la guía', () => {
    expect(formText('aventurero', 'es', 'ella')).toBe('Aventurera')
    expect(formText('nudgeAventurero', 'va', 'el')).toBe("Missió d'aventurer")
    expect(formText('guide2', 'es', 'neutro')).toContain('las de aventura no caducan')
    expect(formText('subtitle', 'es', 'ella')).toContain('jugadoras')
  })

  it('en inglés usa la misma frase para todos', () => {
    expect(formText('profile', 'en', 'ella')).toBe(formText('profile', 'en', 'el'))
  })
})
