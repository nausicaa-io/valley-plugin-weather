import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { FORECAST_DAYS, FORECAST_HOURS, lastSky, reviveForecast, skyKey, type Forecast } from './weather'

const FORECAST_MS = 10 * 60_000
const MAX_PLACES = 100

type Point = { latitude: number; longitude: number }
type Entry = { at: number; value: Promise<Forecast>; loaded?: Forecast }
export interface ForecastStore {
  /** The place's full forecast (16 days, 48 hours); one request per place while it is fresh, whoever asks. */
  load(point: Point): Promise<Forecast>
  /** The fresh forecast already loaded for the place, so a view can show it without a loading state. */
  peek(point: Point): Forecast | undefined
}

/**
 * The forecasts every Weather view shares (sidebar rows, the right sidebar, map pins, the page, note blocks and tab icons):
 * one backend call per place, deduplicated while it runs and kept ten minutes, the least recently used place dropped
 * beyond a hundred. Each view cuts the days and hours it shows (`sliceForecast`).
 */
export function forecastStore(api: ValleyPluginApi): ForecastStore {
  return api.runtime.getOrCreate('weather.forecasts', () => {
    const entries = new Map<string, Entry>()
    const fresh = (key: string) => {
      const entry = entries.get(key)
      if (!entry || Date.now() - entry.at >= FORECAST_MS) return undefined
      entries.delete(key)
      entries.set(key, entry)
      return entry
    }
    return {
      load(point) {
        const key = skyKey(point)
        const hit = fresh(key)
        if (hit) return hit.value
        const entry: Entry = {
          at: Date.now(),
          value: api.backend.call<Forecast>('forecast', { latitude: point.latitude, longitude: point.longitude, days: FORECAST_DAYS, hours: FORECAST_HOURS }).then(raw => {
            const forecast = reviveForecast(raw)
            entry.loaded = forecast
            lastSky.set(key, { code: forecast.current.code, isDay: forecast.current.isDay })
            return forecast
          })
        }
        entry.value.catch(() => { if (entries.get(key) === entry) entries.delete(key) })
        entries.set(key, entry)
        while (entries.size > MAX_PLACES) entries.delete(entries.keys().next().value!)
        return entry.value
      },
      peek: point => fresh(skyKey(point))?.loaded
    }
  })
}
