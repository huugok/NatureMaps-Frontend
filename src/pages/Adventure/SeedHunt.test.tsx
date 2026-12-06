import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdventureState } from '../../services/adventure'
import { renderWithProviders } from '../../test/renderWithProviders'
import { clearAdventureStateCache } from './adventureState'
import { stopBackgroundMusic } from './music'
import { SeedHunt } from './SeedHunt'

const HERE = { latitude: 39.47, longitude: -0.376 }
// La planta está 11 m al norte de la jugadora: dentro de la zona (40 m).
const TARGET = { speciesId: 542, scientificName: 'Platanus orientalis', locationId: 9, latitude: 39.4701, longitude: -0.376, distanceMeters: 11 }

function makeState(seeds: number, testTools = true): AdventureState {
  return {
    profile: { country: 'ES', birthDate: '2000-05-01', titleForm: 'ella', guideSeen: true, applied: { title: null, frame: null, background: null, melody: null } },
    xp: 0, level: 1, xpInLevel: 0, xpForNext: 50, achievements: [], missions: [], rewards: [], capturesEnabled: true, testTools,
    seeds: { unlocked: true, packs: 0, seeds, perHunt: 5 },
  } as AdventureState
}

/** Backend falso; devuelve las peticiones recibidas. */
function stubBackend(handlers: Record<string, (body: unknown) => unknown>) {
  const calls: { method: string; path: string; body: unknown }[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    calls.push({ method, path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const handler = handlers[`${method} ${url.pathname}`]
    return handler ? Response.json(handler(init?.body ? JSON.parse(String(init.body)) : undefined)) : Response.json({ error: 'no' }, { status: 404 })
  }))
  return calls
}

function stubGeolocation(position = HERE) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      watchPosition: (success: PositionCallback) => { setTimeout(() => success({ coords: position } as GeolocationPosition), 0); return 1 },
      clearWatch: () => {},
    },
  })
}

function renderHunt() {
  return renderWithProviders(
    <Routes>
      <Route path="/aventura/caza" element={<SeedHunt />} />
      <Route path="/aventura/captura" element={<p>Pantalla de captura</p>} />
      <Route path="/aventura/juego" element={<p>Inicio aventura</p>} />
    </Routes>,
    { route: '/aventura/caza' },
  )
}

const captured = { status: 'registrada', speciesId: 542, xp: 15, newAchievements: [], energy: { left: 5, max: 5 }, state: makeState(0) }

async function throwAllSeeds() {
  const button = await screen.findByRole('button', { name: 'Lanzar semilla' })
  for (let i = 0; i < 5; i++) fireEvent.click(button)
}

describe('caza con semillas', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); clearAdventureStateCache(); stopBackgroundMusic(); stubGeolocation() })
  afterEach(() => { vi.unstubAllGlobals() })

  it('sin semillas suficientes avisa y no deja cazar', async () => {
    stubBackend({ 'GET /aventura/estado': () => makeState(2) })
    renderHunt()
    expect(await screen.findByText('Necesitas 5 semillas para esta caza.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lanzar semilla' })).not.toBeInTheDocument()
  })

  it('cerca de la planta aparece la zona, crecen 5 semillas y se pide la foto', async () => {
    stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/cerca': () => ({ target: TARGET }) })
    renderHunt()
    const button = await screen.findByRole('button', { name: 'Lanzar semilla' })
    fireEvent.click(button)
    expect(screen.getByText('1 de 5 semillas lanzadas')).toBeInTheDocument()
    for (let i = 0; i < 4; i++) fireEvent.click(button)
    expect(await screen.findByText('Haz una foto para conseguirla', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hacer foto' })).toBeInTheDocument()
  })

  it('lejos de la planta indica a cuántos metros está y no muestra la zona', async () => {
    stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/cerca': () => ({ target: { ...TARGET, latitude: 39.4725 } }) })
    renderHunt()
    expect(await screen.findByText(/Hay una planta nueva a \d+ m/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lanzar semilla' })).not.toBeInTheDocument()
  })

  it('con la foto correcta registra la captura y pasa a la pantalla de resultado', async () => {
    const calls = stubBackend({
      'GET /aventura/estado': () => makeState(5),
      'GET /aventura/cerca': () => ({ target: TARGET }),
      'POST /aventura/caza': () => captured,
    })
    renderHunt()
    await throwAllSeeds()
    fireEvent.click(await screen.findByRole('button', { name: 'Simular foto correcta' }, { timeout: 4000 }))
    expect(await screen.findByText('Pantalla de captura')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST' && c.path === '/aventura/caza')?.body).toEqual({ targetSpeciesId: 542, speciesId: 542 })
  })

  it('si la foto no es la planta buscada lo dice y no pierde nada', async () => {
    stubBackend({
      'GET /aventura/estado': () => makeState(5),
      'GET /aventura/cerca': () => ({ target: TARGET }),
      'POST /aventura/caza': () => ({ ...captured, status: 'no-coincide', xp: 0 }),
    })
    renderHunt()
    await throwAllSeeds()
    fireEvent.click(await screen.findByRole('button', { name: 'Simular foto correcta' }, { timeout: 4000 }))
    expect(await screen.findByText('No parece la que buscas, sigue buscando.')).toBeInTheDocument()
    expect(screen.queryByText('Pantalla de captura')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hacer foto' })).toBeEnabled()
  })

  describe('brújula', () => {
    class FakeOrientation extends Event {}
    const turn = (alpha: number) => act(() => {
      const event = new Event('deviceorientationabsolute')
      Object.assign(event, { alpha, beta: 90, gamma: 0, absolute: true })
      window.dispatchEvent(event)
    })

    beforeEach(() => vi.stubGlobal('DeviceOrientationEvent', FakeOrientation))

    it('si la planta queda fuera de la vista avisa de girar y no deja lanzar', async () => {
      stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/cerca': () => ({ target: TARGET }) })
      renderHunt()
      await screen.findByRole('button', { name: 'Lanzar semilla' })
      turn(180) // mira al sur; la planta está al norte
      expect(await screen.findByText(/Gira el móvil hacia la planta/)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Lanzar semilla' }))
      expect(screen.getByText('0 de 5 semillas lanzadas')).toBeInTheDocument()
      turn(0) // mira al norte: la planta de frente
      await waitFor(() => expect(screen.queryByText(/Gira el móvil hacia la planta/)).not.toBeInTheDocument())
      fireEvent.click(screen.getByRole('button', { name: 'Lanzar semilla' }))
      expect(screen.getByText('1 de 5 semillas lanzadas')).toBeInTheDocument()
    })

    it('en iPhone pide el permiso de sensores con un toque', async () => {
      const requestPermission = vi.fn(async () => 'granted' as const)
      vi.stubGlobal('DeviceOrientationEvent', Object.assign(class extends Event {}, { requestPermission }))
      stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/cerca': () => ({ target: TARGET }) })
      renderHunt()
      fireEvent.click(await screen.findByRole('button', { name: 'Activar la brújula' }))
      await waitFor(() => expect(requestPermission).toHaveBeenCalled())
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Activar la brújula' })).not.toBeInTheDocument())
    })
  })

  describe('ruta virtual en la cámara', () => {
    const route = (id: string, names: [number, string][]) => ({
      id, start: HERE, captured: 0, total: names.length, completed: false,
      stops: names.map(([speciesId, scientificName]) => ({ speciesId, scientificName, captured: false, locationId: null, latitude: null, longitude: null })),
    })
    const catalog = { species: [{ id: 1, scientificName: 'Citrus x aurantium', names: [], image: { url: '/naranjo.jpg' } }, { id: 2, scientificName: 'Gazania rigens', names: [] }, { id: 3, scientificName: 'Adonis annua', names: [] }, { id: 4, scientificName: 'Gazania x', names: [] }] }
    const routes = { routes: [route('r1', [[1, 'Citrus x aurantium'], [542, 'Platanus orientalis'], [3, 'Olea europaea']]), route('r2', [[4, 'Quercus ilex'], [5, 'Ficus carica'], [6, 'Pinus halepensis']])] }

    function renderVirtual() {
      return renderWithProviders(
        <Routes>
          <Route path="/aventura/caza" element={<SeedHunt />} />
          <Route path="/aventura/captura" element={<p>Pantalla de captura</p>} />
        </Routes>,
        { route: '/aventura/caza?virtual=1' },
      )
    }

    it('empieza con dos rutas, cuenta pasos y a unos 5 pasos aparece el brillo con el sobre de semillas', async () => {
      const calls = stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/rutas': () => routes, 'GET /species': () => catalog, 'POST /aventura/caza': () => captured })
      renderVirtual()
      fireEvent.click(await screen.findByRole('button', { name: 'Ruta virtual 1' }))
      expect(screen.queryByRole('button', { name: 'Lanzar semilla' })).not.toBeInTheDocument()
      const step = screen.getByRole('button', { name: 'Dar un paso' })
      for (let i = 0; i < 3; i++) fireEvent.click(step)
      expect(screen.queryByRole('button', { name: 'Lanzar semilla' })).not.toBeInTheDocument()
      for (let i = 0; i < 3; i++) fireEvent.click(step)
      const packet = await screen.findByRole('button', { name: 'Lanzar semilla' })
      for (let i = 0; i < 5; i++) fireEvent.click(packet)
      fireEvent.click(await screen.findByRole('button', { name: 'Hacer foto' }, { timeout: 4000 }))
      expect(document.querySelector('img[src="/naranjo.jpg"]')).not.toBeNull()
      expect(await screen.findByText('Pantalla de captura')).toBeInTheDocument()
      expect(calls.find((c) => c.method === 'POST' && c.path === '/aventura/caza')?.body).toEqual({ targetSpeciesId: 1, speciesId: 1 })
      expect(calls.some((c) => c.path === '/aventura/cerca')).toBe(false)
    })

    it('cada paso del acelerómetro avanza como un toque de «Dar un paso»', async () => {
      stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/rutas': () => routes, 'GET /species': () => catalog })
      renderVirtual()
      fireEvent.click(await screen.findByRole('button', { name: 'Ruta virtual 2' }))
      for (let i = 0; i < 8; i++) {
        act(() => {
          const quiet = Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 } })
          const bump = Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x: 0, y: 0, z: 13.5 } })
          window.dispatchEvent(quiet)
          vi.spyOn(performance, 'now').mockReturnValue(1000 + i * 600)
          window.dispatchEvent(bump)
        })
      }
      expect(await screen.findByRole('button', { name: 'Lanzar semilla' })).toBeInTheDocument()
      vi.restoreAllMocks()
    })

    it('tras una captura se sigue la ruta con las paradas que quedan', async () => {
      sessionStorage.setItem('naturemaps:virtual-route', JSON.stringify({ idx: 0, heading: 0 }))
      const first = routes.routes[0]
      const progressed = { routes: [{ ...first, stops: first.stops.map((st, i) => ({ ...st, captured: i === 0 })) }, routes.routes[1]] }
      stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/rutas': () => progressed, 'GET /species': () => catalog })
      renderVirtual()
      // Sin elegir ruta: arranca sola con la siguiente planta sin cazar (la 542).
      expect(await screen.findByRole('button', { name: 'Dar un paso' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Ruta virtual 1' })).not.toBeInTheDocument()
      sessionStorage.clear()
    })

    it('caza de especies virtual (sin semillas): al llegar a la planta pide la foto directamente', async () => {
      const calls = stubBackend({ 'GET /aventura/estado': () => makeState(0), 'GET /aventura/rutas': () => routes, 'GET /species': () => catalog, 'POST /aventura/caza': () => captured })
      renderWithProviders(
        <Routes>
          <Route path="/aventura/caza" element={<SeedHunt />} />
          <Route path="/aventura/captura" element={<p>Pantalla de captura</p>} />
        </Routes>,
        { route: '/aventura/caza?virtual=1&semillas=0' },
      )
      fireEvent.click(await screen.findByRole('button', { name: 'Ruta virtual 1' }))
      const step = screen.getByRole('button', { name: 'Dar un paso' })
      for (let i = 0; i < 6; i++) fireEvent.click(step)
      expect(screen.queryByRole('button', { name: 'Lanzar semilla' })).not.toBeInTheDocument()
      fireEvent.click(await screen.findByRole('button', { name: 'Hacer foto' }))
      expect(await screen.findByText('Pantalla de captura')).toBeInTheDocument()
      expect(calls.find((c) => c.method === 'POST' && c.path === '/aventura/caza')?.body).toEqual({ targetSpeciesId: 1, speciesId: 1 })
    })

    it('en pruebas, sin ninguna planta real cerca pasa solo a las plantas virtuales', async () => {
      stubBackend({ 'GET /aventura/estado': () => makeState(5), 'GET /aventura/cerca': () => ({ target: null }), 'GET /aventura/rutas': () => routes, 'GET /species': () => catalog })
      renderHunt()
      expect(await screen.findByRole('button', { name: 'Ruta virtual 1' })).toBeInTheDocument()
    })
  })
})
