import { describe, expect, it, vi } from 'vitest'
import L from 'leaflet'
import { ROUTE_LINE_COLOR, addRouteOverlay, createNumberedStopIcon, createRouteEndIcon, createRouteStartIcon } from './routeOverlay'
import type { RouteDetail, RouteStop } from '../../services/routes'

const base: RouteStop = {
  kind: 'poi', id: 1, name: 'Museo', latitude: 39.47, longitude: -0.37, speciesId: null,
}

function htmlOf(icon: ReturnType<typeof createNumberedStopIcon>): HTMLElement {
  return icon.options.html as HTMLElement
}

describe('createNumberedStopIcon', () => {
  it('numera cada parada en orden secuencial', () => {
    expect(htmlOf(createNumberedStopIcon(base, 0)).querySelector('.route-stop__number')?.textContent).toBe('1')
    expect(htmlOf(createNumberedStopIcon(base, 3)).querySelector('.route-stop__number')?.textContent).toBe('4')
  })

  it('el distintivo de patrocinio aparece solo en las paradas sponsor', () => {
    expect(htmlOf(createNumberedStopIcon(base, 1)).querySelector('.route-stop__sponsor')).toBeNull()
    const sponsor = createNumberedStopIcon({ ...base, kind: 'sponsor', businessName: 'Comercio' }, 2)
    expect(htmlOf(sponsor).querySelector('.route-stop__sponsor')?.textContent).toBe('★')
    expect(htmlOf(sponsor).querySelector('.route-stop__number')?.textContent).toBe('3')
  })

  it('diferencia visualmente paradas descubiertas, activa y pendientes (PA3)', () => {
    const discovered = htmlOf(createNumberedStopIcon(base, 0, 'discovered'))
    expect(discovered.classList.contains('route-stop--discovered')).toBe(true)
    expect(discovered.dataset.state).toBe('discovered')
    expect(discovered.querySelector('.route-stop__check')?.textContent).toBe('✓')
    expect(discovered.querySelector('.route-stop__number')?.textContent).toBe('1')

    const active = htmlOf(createNumberedStopIcon(base, 2, 'active'))
    expect(active.classList.contains('route-stop--active')).toBe(true)
    expect(active.dataset.state).toBe('active')
    expect(active.querySelector('.route-stop__check')).toBeNull()

    const pending = htmlOf(createNumberedStopIcon(base, 3, 'pending'))
    expect(pending.classList.contains('route-stop--pending')).toBe(true)
    expect(pending.dataset.state).toBe('pending')
    expect(pending.querySelector('.route-stop__check')).toBeNull()
  })

  it('createRouteEndIcon diferencia visualmente el marcador de fin', () => {
    const endIcon = createRouteEndIcon()
    expect(endIcon.options.className).toBe('route-end-icon')
  })

  it('addRouteOverlay pinta inicio y fin en rutas lineales y solo inicio en circulares', () => {
    const markerSpy = vi.spyOn(L, 'marker')
    const fakeMap = { addLayer: vi.fn() } as unknown as L.Map
    const lineal: RouteDetail = {
      id: 1,
      name: 'Lineal',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 500,
      durationSeconds: 300,
      start: { latitude: 39.47, longitude: -0.37 },
      description: 'desc',
      stopsCount: 2,
      userId: 2,
      origin: 'Usuario',
      stops: [base, { ...base, id: 2, name: 'Palau', latitude: 39.466, longitude: -0.36 }],
      path: [{ latitude: 39.47, longitude: -0.37 }, { latitude: 39.466, longitude: -0.36 }],
    }

    addRouteOverlay(fakeMap, lineal)
    expect(markerSpy.mock.calls.some((call) => call[1]?.icon?.options?.className === 'route-start-icon')).toBe(true)
    expect(markerSpy.mock.calls.some((call) => call[1]?.icon?.options?.className === 'route-end-icon')).toBe(true)

    markerSpy.mockClear()
    addRouteOverlay(fakeMap, { ...lineal, shape: 'circular' })
    expect(markerSpy.mock.calls.some((call) => call[1]?.icon?.options?.className === 'route-start-icon')).toBe(true)
    expect(markerSpy.mock.calls.some((call) => call[1]?.icon?.options?.className === 'route-end-icon')).toBe(false)
    markerSpy.mockRestore()
  })

  it('usa tokens turquesa en ROUTE_LINE_COLOR y clases CSS dedicadas para inicio y fin', () => {
    expect(ROUTE_LINE_COLOR).toBe('var(--color-catalog-dark)')
    expect(ROUTE_LINE_COLOR).not.toMatch(/^#/)
    expect(createRouteStartIcon().options.className).toBe('route-start-icon')
    expect(createRouteEndIcon().options.className).toBe('route-end-icon')
  })
})
