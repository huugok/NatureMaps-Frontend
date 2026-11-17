import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { LANGUAGE_STORAGE_KEY } from '../../services/languagePreference'
import { DEFAULT_NEARBY_RADIUS } from '../../services/nearby'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Settings } from './Settings'

const onBack = () => {}

describe('Settings', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('muestra las cinco secciones y los valores iniciales', () => {
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    expect(screen.getByRole('region', { name: 'Modo de uso' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Idioma base' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Descargas' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Notificaciones' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Mapa' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Normal' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Descargar solo con wifi' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'Plantas en flor de la temporada' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Mostrar nombres de plantas' })).toBeChecked()
  })

  it.each([
    {
      language: 'es' as const,
      title: 'Ajustes',
      mode: 'Modo de uso',
      wifi: 'Descargar solo con wifi',
      flowers: 'Plantas en flor de la temporada',
      names: 'Mostrar nombres de plantas',
      map: 'Satélite',
      reset: 'Restablecer valores',
    },
    {
      language: 'va' as const,
      title: 'Ajustos',
      mode: 'Mode d’ús',
      wifi: 'Descarregar només amb wifi',
      flowers: 'Plantes de temporada en flor',
      names: 'Mostra els noms de les plantes',
      map: 'Satèl·lit',
      reset: 'Restablir els valors',
    },
    {
      language: 'en' as const,
      title: 'Settings',
      mode: 'Usage mode',
      wifi: 'Download only on Wi-Fi',
      flowers: 'Seasonal flowering plants',
      names: 'Show plant names',
      map: 'Satellite',
      reset: 'Reset settings',
    },
  ])('traduce todos los ajustes a $language', ({ language, title, mode, wifi, flowers, names, map, reset }) => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
    renderWithProviders(<Settings language={language} onBack={onBack} />)

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: mode })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: wifi })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: flowers })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: names })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: map })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: reset })).toBeInTheDocument()
  })

  it('guarda modo, idioma y preferencias al instante y los recupera tras volver a montar', async () => {
    const view = renderWithProviders(<Settings language="es" onBack={onBack} />)

    fireEvent.click(screen.getByRole('radio', { name: /Paseo tranquilo/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Valencià' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Descarregar només amb wifi' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Plantes de temporada en flor' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Satèl·lit' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Mostra els noms de les plantes' }))

    expect(screen.getByRole('heading', { name: 'Ajustos' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Passeig tranquil/ })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Descarregar només amb wifi' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Plantes de temporada en flor' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Satèl·lit' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Mostra els noms de les plantes' })).not.toBeChecked()

    view.unmount()
    renderWithProviders(<Settings language="va" onBack={onBack} />)

    await waitFor(() => expect(screen.getByRole('radio', { name: /Passeig tranquil/ })).toBeChecked())
    expect(screen.getByRole('radio', { name: 'Satèl·lit' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Descarregar només amb wifi' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Plantes de temporada en flor' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'Mostra els noms de les plantes' })).not.toBeChecked()
  })

  it('guarda el radio del mapa y permite restaurar los valores sin eliminar descargas', () => {
    localStorage.setItem('naturemaps:radius', '700')
    localStorage.setItem('naturemaps:downloaded-zones', 'jardin-del-turia')
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    fireEvent.change(screen.getByLabelText(/Radio para mostrar plantas cercanas/), {
      target: { value: '2500' },
    })
    expect(localStorage.getItem('naturemaps:radius')).toBe('2500')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer valores' }))

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('Se restablecerán el modo de uso')
    expect(dialog).toHaveTextContent('Las rutas descargadas se conservarán')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer' }))

    expect(screen.getByRole('radio', { name: 'Normal' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Español' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Descargar solo con wifi' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'Plantas en flor de la temporada' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Mostrar nombres de plantas' })).toBeChecked()
    expect(screen.getByLabelText(/Radio para mostrar plantas cercanas/)).toHaveValue(
      String(DEFAULT_NEARBY_RADIUS),
    )
    expect(localStorage.getItem('naturemaps:downloaded-zones')).toBe('jardin-del-turia')
  })

  it('permite cancelar el restablecimiento', () => {
    renderWithProviders(<Settings language="es" onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer valores' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
