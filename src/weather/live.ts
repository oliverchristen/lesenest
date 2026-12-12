import type { Weather } from '../room/LibraryScene'

/** Open-Meteo: free, no key, run from Switzerland. Data under CC BY 4.0. */
export const OPEN_METEO = 'https://api.open-meteo.com'

/** Rounds a coordinate to 0.1° (about 10 km), so only a rough location ever leaves the browser. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 10) / 10
}

export function forecastUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: roundCoordinate(latitude).toFixed(1),
    longitude: roundCoordinate(longitude).toFixed(1),
    current: 'weather_code,is_day',
  })
  return `${OPEN_METEO}/v1/forecast?${params}`
}

/** Maps a WMO weather code to the room's weather; dry weather is sunny by day and a clear night otherwise. */
export function weatherFromCode(code: number, isDay: boolean): Weather {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain'
  return isDay ? 'sunny' : 'clear'
}

export class LocationDenied extends Error {}

/** Asks the browser for the location. The browser shows its own permission prompt. */
export function currentPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new LocationDenied('no geolocation'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      (e) => reject(e.code === e.PERMISSION_DENIED ? new LocationDenied(e.message) : new Error(e.message)),
      // A rough, possibly cached position is enough for the weather.
      { enableHighAccuracy: false, maximumAge: 30 * 60_000, timeout: 15_000 },
    )
  })
}

/** The weather right now at the user's rough location. Nothing is stored. */
export async function fetchLiveWeather(): Promise<Weather> {
  const { latitude, longitude } = await currentPosition()
  const response = await fetch(forecastUrl(latitude, longitude))
  if (!response.ok) throw new Error(`Open-Meteo ${response.status}`)
  const data = (await response.json()) as { current?: { weather_code?: number; is_day?: number } }
  const code = data.current?.weather_code
  if (typeof code !== 'number') throw new Error('Open-Meteo: no current weather')
  return weatherFromCode(code, data.current?.is_day === 1)
}
