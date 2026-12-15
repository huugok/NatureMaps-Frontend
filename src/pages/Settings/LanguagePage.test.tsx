import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { LanguagePage } from './LanguagePage'

describe('LanguagePage', () => {
  beforeEach(() => localStorage.clear())

  it('en el modo aventura se viste con los colores del juego y guarda el idioma', () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'aventura' }))
    const onSave = vi.fn()
    const onBack = vi.fn()
    renderWithProviders(<LanguagePage language="es" onBack={onBack} onSave={onSave} />)
    expect(document.querySelector('.adv-bg .adv-skin')).not.toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'English' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSave).toHaveBeenCalledWith('en')
    expect(onBack).toHaveBeenCalled()
  })

  it('en los demás modos (también el educativo) no cambia', () => {
    for (const mode of ['descubridor', 'educativo']) {
      localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode }))
      const { unmount } = renderWithProviders(<LanguagePage language="es" onBack={vi.fn()} onSave={vi.fn()} />)
      expect(document.querySelector('.adv-skin')).toBeNull()
      unmount()
    }
  })
})
