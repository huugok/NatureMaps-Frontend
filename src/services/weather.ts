import type { Language } from '../types/language'

export type WeatherKind =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm'

export interface Coordinates {
  latitude: number
  longitude: number
}

export const RUZAFA_COORDS: Coordinates = {
  latitude: 39.4626,
  longitude: -0.3736,
}

export interface CurrentWeather {
  temperatureC: number
  kind: WeatherKind
  weatherCode: number
  isDay: boolean
}

const CACHE_TTL_MS = 15 * 60 * 1000

const weatherCache = new Map<string, { value: CurrentWeather; fetchedAt: number }>()
const placeCache = new Map<string, { value: string; fetchedAt: number }>()

function coordsKey(coords: Coordinates): string {
  return `${coords.latitude.toFixed(2)},${coords.longitude.toFixed(2)}`
}

export function clearWeatherCache(): void {
  weatherCache.clear()
  placeCache.clear()
}

/** Clasifica un código WMO de Open-Meteo en una categoría visual de clima. */
export function weatherKindFromWmo(code: number, isDay: boolean): WeatherKind {
  if (code === 0) return isDay ? 'clear-day' : 'clear-night'
  if (code === 1 || code === 2) return isDay ? 'partly-cloudy-day' : 'partly-cloudy-night'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95 && code <= 99) return 'storm'
  return 'cloudy'
}

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: unknown
    weather_code?: unknown
    is_day?: unknown
  }
}

/** Obtiene el tiempo actual para unas coordenadas desde Open-Meteo con caché en memoria. */
export async function fetchWeather(
  coords: Coordinates = RUZAFA_COORDS,
  signal?: AbortSignal,
): Promise<CurrentWeather | null> {
  const key = coordsKey(coords)
  const cached = weatherCache.get(key)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.value
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}&current=temperature_2m,weather_code,is_day&timezone=auto`

  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    const data = (await response.json()) as OpenMeteoResponse
    const temperature = data?.current?.temperature_2m
    const weatherCode = data?.current?.weather_code
    if (
      typeof temperature !== 'number' ||
      !Number.isFinite(temperature) ||
      typeof weatherCode !== 'number' ||
      !Number.isFinite(weatherCode)
    ) {
      return null
    }
    const isDay = data.current?.is_day !== 0
    const value: CurrentWeather = {
      temperatureC: temperature,
      weatherCode,
      isDay,
      kind: weatherKindFromWmo(weatherCode, isDay),
    }
    weatherCache.set(key, { value, fetchedAt: Date.now() })
    return value
  } catch {
    return null
  }
}

export function fetchValenciaWeather(signal?: AbortSignal): Promise<CurrentWeather | null> {
  return fetchWeather(RUZAFA_COORDS, signal)
}

interface NominatimReverseResponse {
  address?: Record<string, unknown>
}

function firstString(address: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = address[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

/** Obtiene barrio/localidad y ciudad a partir de coordenadas mediante Nominatim. */
export async function fetchPlaceLabel(
  coords: Coordinates,
  lang: Language,
  signal?: AbortSignal,
): Promise<string | null> {
  const key = `${coordsKey(coords)}:${lang}`
  const cached = placeCache.get(key)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.value
  }

  const acceptLang = lang === 'va' ? 'ca' : lang
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}&zoom=16&addressdetails=1&accept-language=${acceptLang}`

  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    const data = (await response.json()) as NominatimReverseResponse
    if (!data?.address || typeof data.address !== 'object') return null

    const area = firstString(data.address, ['neighbourhood', 'suburb', 'quarter', 'city_district'])
    const city = firstString(data.address, ['city', 'town', 'village', 'municipality'])
    const shortCity = city && /^val[eè]ncia$/i.test(city) ? 'VLC' : city

    let label: string | null = null
    if (area && shortCity && area.toLowerCase() !== city?.toLowerCase()) {
      label = `${area}, ${shortCity}`
    } else {
      label = area ?? city ?? null
    }

    if (label) {
      placeCache.set(key, { value: label, fetchedAt: Date.now() })
    }
    return label
  } catch {
    return null
  }
}
