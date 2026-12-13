import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearWeatherCache,
  fetchPlaceLabel,
  fetchValenciaWeather,
  fetchWeather,
  RUZAFA_COORDS,
  weatherKindFromWmo,
} from './weather'

describe('weather service', () => {
  beforeEach(() => {
    clearWeatherCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('clasifica códigos WMO con distinción día y noche', () => {
    expect(weatherKindFromWmo(0, true)).toBe('clear-day')
    expect(weatherKindFromWmo(0, false)).toBe('clear-night')
    expect(weatherKindFromWmo(2, true)).toBe('partly-cloudy-day')
    expect(weatherKindFromWmo(2, false)).toBe('partly-cloudy-night')
    expect(weatherKindFromWmo(3, true)).toBe('cloudy')
    expect(weatherKindFromWmo(45, true)).toBe('fog')
    expect(weatherKindFromWmo(53, true)).toBe('drizzle')
    expect(weatherKindFromWmo(63, true)).toBe('rain')
    expect(weatherKindFromWmo(73, true)).toBe('snow')
    expect(weatherKindFromWmo(95, true)).toBe('storm')
  })

  it('obtiene el clima actual de Open-Meteo y lo cachea por coordenadas', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      const temp = url.includes('latitude=40.41') ? 15.2 : 22.6
      return Promise.resolve(
        new Response(
          JSON.stringify({
            current: { temperature_2m: temp, weather_code: 0, is_day: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const first = await fetchValenciaWeather()
    const second = await fetchWeather(RUZAFA_COORDS)
    const madrid = await fetchWeather({ latitude: 40.4168, longitude: -3.7038 })

    expect(first?.temperatureC).toBe(22.6)
    expect(second).toEqual(first)
    expect(madrid?.temperatureC).toBe(15.2)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('formatea barrio y ciudad desde Nominatim y acorta Valencia a VLC', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ address: { neighbourhood: 'Benimaclet', city: 'València' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ address: { suburb: 'El Carmen', town: 'Paterna' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ address: { city: 'Torrent' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
    )

    expect(await fetchPlaceLabel({ latitude: 39.48, longitude: -0.35 }, 'es')).toBe('Benimaclet, VLC')
    expect(await fetchPlaceLabel({ latitude: 39.50, longitude: -0.44 }, 'es')).toBe('El Carmen, Paterna')
    expect(await fetchPlaceLabel({ latitude: 39.43, longitude: -0.46 }, 'es')).toBe('Torrent')
  })

  it('devuelve null ante respuestas inválidas o errores de red', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    expect(await fetchValenciaWeather()).toBeNull()

    clearWeatherCache()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')))
    expect(await fetchValenciaWeather()).toBeNull()
    expect(await fetchPlaceLabel(RUZAFA_COORDS, 'es')).toBeNull()
  })
})
