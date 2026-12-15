import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DiscoveryRoute } from '../../services/adventure'
import { RouteOverlay, distanceMeters, nearestRoute, projectStops } from './RouteOverlay'

const HERE = { latitude: 39.47, longitude: -0.376 }
const stop = (speciesId: number, dLat: number, dLon: number, captured = false) => ({
  speciesId, scientificName: `Planta ${speciesId}`, captured, locationId: speciesId,
  latitude: HERE.latitude + dLat, longitude: HERE.longitude + dLon,
})
const route: DiscoveryRoute = {
  id: 'casco-antiguo', start: HERE, captured: 1, total: 3, completed: false,
  stops: [stop(1, 0.0002, 0, true), stop(2, 0.0004, 0), stop(3, 0.0004, 0.0004)], // ~22 m, ~44 m al norte y ~44 m al nordeste
}
const SIZE = { width: 400, height: 800 }

describe('ruta sobre la cámara', () => {
  it('elige la ruta con una parada cerca y descarta las lejanas', () => {
    expect(nearestRoute([route], HERE)).toBe(route)
    expect(nearestRoute([route], { latitude: 39.5, longitude: -0.376 })).toBeNull()
    expect(distanceMeters(HERE, { latitude: 39.4702, longitude: -0.376 })).toBeCloseTo(22.3, 0)
  })

  it('mirando al norte, la parada de enfrente queda en el centro y la cercana más abajo', () => {
    const [first, second] = projectStops(route, HERE, 0, SIZE)
    expect(first.x).toBeCloseTo(200, 0)
    expect(second.x).toBeCloseTo(200, 0)
    expect(first.y).toBeGreaterThan(second.y) // la más cercana se ve más abajo (más cerca del suelo del móvil)
    expect(first.visible).toBe(true)
  })

  it('la parada que queda a un lado sale de la vista al girar el móvil', () => {
    const north = projectStops(route, HERE, 0, SIZE)
    const south = projectStops(route, HERE, 180, SIZE)
    expect(north[0].visible).toBe(true)
    expect(south[0].visible).toBe(false)
    expect(south[0].delta).toBeCloseTo(180, 0)
  })

  it('sin brújula toma como delante la parada más cercana', () => {
    const [first] = projectStops(route, HERE, null, SIZE)
    expect(first.x).toBeCloseTo(200, 0)
  })

  it('dibuja el nombre y la distancia de cada parada visible', () => {
    render(<RouteOverlay stops={projectStops(route, HERE, 0, SIZE)} nameOf={(_, scientific) => scientific} width={SIZE.width} height={SIZE.height} />)
    expect(screen.getByText('Planta 1')).toBeInTheDocument()
    expect(screen.getByText('22 m')).toBeInTheDocument()
  })
})
