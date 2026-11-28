import type { PluginBackendApi } from '@valley/plugin-sdk'
import { FORECAST_DAYS, FORECAST_HOURS, GRID_COLUMNS, GRID_HOURS, GRID_POINTS, GRID_ROWS, GRID_SERIES, MAX_DAYS, MAX_HOURS, gridPositions, sliceForecast, type DayWeather, type Forecast, type GridData, type GridSeries, type HourWeather, type Place } from '../weather'

const FORECAST_HOST = 'api.open-meteo.com'
/** OpenStreetMap's own tile server, free with attribution and a client that names itself. */
const TILE_HOST = 'tile.openstreetmap.org'
const TILE_CLIENT = 'Valley-Weather (+https://github.com/nausicaa-io/valley-plugin-weather)'
const MAX_TILE_ZOOM = 18
const GEOCODING_HOST = 'geocoding-api.open-meteo.com'
const FORECAST_TTL = 10 * 60_000
const PLACE_TTL = 30 * 86_400_000
const CURRENT = 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index'
const HOURLY = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,is_day,wind_speed_10m,uv_index'
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset,wind_speed_10m_max,uv_index_max'
const GRID_KEYS: Record<GridSeries, string> = { temperature: 'temperature_2m', precipitation: 'precipitation', wind: 'wind_speed_10m', windDirection: 'wind_direction_10m', cloud: 'cloud_cover' }
const GRID_VALUES = GRID_SERIES.map(series => GRID_KEYS[series]).join(',')
const GRID_TTL = 15 * 60_000
const LANGUAGES = new Set(['en', 'de', 'es', 'fr', 'zh'])
const MAX_PARALLEL = 2
const MAX_TILE_PARALLEL = 6
/** Kept answers: forecasts by place, layer grids by area, map tiles by their PNG size (base64 text, one byte a character). */
const MAX_FORECASTS = 100
const MAX_GRIDS = 24
const MAX_TILE_BYTES = 6 * 1024 * 1024
const RATE_LIMIT_RETRIES = 1

/** JSON from a base64 body, read as UTF-8. */
export function json(base64: string): unknown {
  const binary = atob(base64)
  try { return JSON.parse(decodeURIComponent(escape(binary))) } catch (error) {
    if (!(error instanceof URIError)) throw error
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, character => character.charCodeAt(0))))
  }
}

const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const number = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN
const optional = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const text = (value: unknown): string => typeof value === 'string' ? value : ''

/** The first match of an Open-Meteo geocoding answer, or null. */
export function parsePlace(body: unknown): Place | null {
  const first = record(list(record(body).results)[0])
  const latitude = number(first.latitude), longitude = number(first.longitude)
  if (!text(first.name) || Number.isNaN(latitude) || Number.isNaN(longitude)) return null
  return { name: text(first.name), region: text(first.admin1), country: text(first.country), latitude, longitude }
}

/** An Open-Meteo forecast answer as the view's model; hours before the current one are dropped. */
export function parseForecast(body: unknown, hours: number): Forecast {
  const root = record(body), current = record(root.current), hourly = record(root.hourly), daily = record(root.daily)
  const now = text(current.time)
  if (!now || Number.isNaN(number(current.temperature_2m))) throw new Error('invalidResponse')
  const hour = now.slice(0, 13)
  const times = list(hourly.time).map(text)
  const hourRows: HourWeather[] = times.map((time, index) => ({
    time,
    temperature: number(list(hourly.temperature_2m)[index]),
    apparent: number(list(hourly.apparent_temperature)[index]),
    precipitationProbability: optional(list(hourly.precipitation_probability)[index]),
    precipitation: optional(list(hourly.precipitation)[index]),
    code: number(list(hourly.weather_code)[index]),
    isDay: list(hourly.is_day)[index] === 1,
    wind: optional(list(hourly.wind_speed_10m)[index]),
    uv: optional(list(hourly.uv_index)[index])
  })).filter(row => row.time.slice(0, 13) >= hour && !Number.isNaN(row.temperature)).slice(0, hours)
  const dayRows: DayWeather[] = list(daily.time).map(text).map((date, index) => ({
    date,
    code: number(list(daily.weather_code)[index]),
    max: number(list(daily.temperature_2m_max)[index]),
    min: number(list(daily.temperature_2m_min)[index]),
    precipitation: number(list(daily.precipitation_sum)[index]),
    precipitationProbability: optional(list(daily.precipitation_probability_max)[index]),
    sunrise: text(list(daily.sunrise)[index]),
    sunset: text(list(daily.sunset)[index]),
    windMax: number(list(daily.wind_speed_10m_max)[index]),
    uvMax: optional(list(daily.uv_index_max)[index])
  })).filter(row => row.date && !Number.isNaN(row.max) && !Number.isNaN(row.min))
  return {
    latitude: number(root.latitude),
    longitude: number(root.longitude),
    elevation: optional(root.elevation),
    timezone: text(root.timezone),
    current: {
      time: now,
      temperature: number(current.temperature_2m),
      apparent: number(current.apparent_temperature),
      humidity: number(current.relative_humidity_2m),
      precipitation: number(current.precipitation),
      code: number(current.weather_code),
      isDay: current.is_day === 1,
      pressure: number(current.pressure_msl),
      wind: number(current.wind_speed_10m),
      gusts: number(current.wind_gusts_10m),
      windDirection: number(current.wind_direction_10m),
      uv: number(current.uv_index)
    },
    hourly: hourRows,
    daily: dayRows
  }
}

/**
 * An Open-Meteo answer for the grid's positions (an array in `gridPositions` order, or one object for one position) as
 * the layer's frames: the current values first, then the coming hours (unix times; every position shares them), packed
 * as `GridData`.
 */
export function parseGrid(body: unknown): GridData {
  const answers = (Array.isArray(body) ? body : [body]).map(record)
  const first = answers[0] ?? {}
  const now = number(record(first.current).time)
  if (Number.isNaN(now)) throw new Error('invalidResponse')
  const hourTimes = list(record(first.hourly).time).map(number)
  const hours: number[] = []
  for (let index = 0; index < hourTimes.length && hours.length < GRID_HOURS; index++) if (hourTimes[index] > now) hours.push(index)
  const frames = hours.length + 1, size = frames * GRID_POINTS
  const values = new Float64Array(size * GRID_SERIES.length).fill(Number.NaN)
  GRID_SERIES.forEach((series, seriesIndex) => {
    const key = GRID_KEYS[series], base = seriesIndex * size
    for (let point = 0; point < Math.min(GRID_POINTS, answers.length); point++) {
      const answer = answers[point], current = record(answer.current), hourly = list(record(answer.hourly)[key])
      const present = current[key]
      if (typeof present === 'number' && Number.isFinite(present)) values[base + point] = present
      for (let frame = 1; frame < frames; frame++) {
        const value = hourly[hours[frame - 1]]
        if (typeof value === 'number' && Number.isFinite(value)) values[base + frame * GRID_POINTS + point] = value
      }
    }
  })
  return { times: [now, ...hours.map(index => hourTimes[index])].map(time => time * 1000), values: new Uint8Array(values.buffer) }
}

/** A value for the UI channel, which carries only finite numbers: `JSON` turns NaN (a value Open-Meteo left out) into null. */
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Keeps `value` as the most recently used entry; the least recently used go first beyond `max`. */
function remember<K, V>(cache: Map<K, V>, key: K, value: V, max: number): void {
  cache.delete(key)
  cache.set(key, value)
  while (cache.size > max) cache.delete(cache.keys().next().value!)
}
function recall<K, V>(cache: Map<K, V>, key: K): V | undefined {
  const value = cache.get(key)
  if (value !== undefined) { cache.delete(key); cache.set(key, value) }
  return value
}

function input(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalidInput')
  return value as Record<string, unknown>
}
function bounded(value: unknown, limit: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > limit) throw new Error('invalidInput')
  return value
}
function whole(value: unknown, maximum: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > maximum) throw new Error('invalidInput')
  return value
}

export function register(api: PluginBackendApi, { rateLimitPauseMs = 2000 }: { rateLimitPauseMs?: number } = {}): () => Promise<void> {
  const requests = new Set<string>()
  const forecasts = new Map<string, { at: number; value: Promise<Forecast> }>()
  const grids = new Map<string, { at: number; value: Promise<GridData> }>()
  let disposed = false

  // Open-Meteo answers a burst of parallel requests from one client with 429 (25 Nov: one of six blocks of a note),
  // so at most two run at once and a 429 is asked once more after a pause.
  let running = 0
  const waiting: (() => void)[] = []
  const slot = async () => {
    while (running >= MAX_PARALLEL) await new Promise<void>(resolve => waiting.push(resolve))
    running++
    return () => { running--; waiting.shift()?.() }
  }
  const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
  const request = async (url: string) => {
    for (let attempt = 0; ; attempt++) {
      if (disposed) throw new Error('unavailable')
      const release = await slot()
      const requestId = crypto.randomUUID()
      requests.add(requestId)
      let status: number
      try {
        const result = await api.network.fetch({ url, method: 'GET', headers: { Accept: 'application/json' }, requestId, timeoutMs: 15_000, maxResponseBytes: 2_000_000 })
        if (disposed) throw new Error('unavailable')
        status = result.status
        if (status >= 200 && status < 300) return json(result.bodyBase64)
      } finally { requests.delete(requestId); release() }
      if (status === 429 && attempt < RATE_LIMIT_RETRIES) { await pause(rateLimitPauseMs); continue }
      if (status === 429) throw new Error('rateLimit')
      if (status === 400) throw new Error('badRequest')
      throw new Error('serviceError')
    }
  }

  const geocode = async (raw: unknown): Promise<Place | null> => {
    const query = input(raw).query, language = text(input(raw).language).slice(0, 2).toLowerCase()
    if (typeof query !== 'string' || !query.trim() || query.length > 100) throw new Error('invalidInput')
    const lang = LANGUAGES.has(language) ? language : 'en'
    const key = `${lang}:${query.trim().toLowerCase()}`
    try {
      const cached = await api.cache.get<Place | 'none'>('places', key)
      if (cached === 'none') return null
      if (cached && typeof cached === 'object') return cached
    } catch { /* a cache miss */ }
    const place = parsePlace(await request(`https://${GEOCODING_HOST}/v1/search?${new URLSearchParams({ name: query.trim(), count: '1', language: lang, format: 'json' })}`))
    void api.cache.set('places', key, place ?? 'none', { ttlMs: place ? PLACE_TTL : 86_400_000 }).catch(() => {})
    return place
  }

  // One request per place at the full size (16 days, 48 hours), whatever part a view shows: the sidebars, the pins, the
  // page and every note block share it and get their part cut from it.
  const forecast = async (raw: unknown): Promise<Forecast> => {
    const value = input(raw)
    const latitude = bounded(value.latitude, 90), longitude = bounded(value.longitude, 180)
    const days = whole(value.days ?? 7, MAX_DAYS), hours = whole(value.hours ?? 24, MAX_HOURS)
    const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`
    let hit = recall(forecasts, key)
    if (!hit || Date.now() - hit.at >= FORECAST_TTL) {
      const query = new URLSearchParams({
        latitude: latitude.toFixed(4), longitude: longitude.toFixed(4), current: CURRENT, hourly: HOURLY, daily: DAILY,
        timezone: 'auto', forecast_days: String(FORECAST_DAYS), forecast_hours: String(FORECAST_HOURS + 1)
      })
      const pending = request(`https://${FORECAST_HOST}/v1/forecast?${query}`).then(body => wire(parseForecast(body, FORECAST_HOURS)))
      hit = { at: Date.now(), value: pending }
      remember(forecasts, key, hit, MAX_FORECASTS)
      pending.catch(() => { if (forecasts.get(key)?.value === pending) forecasts.delete(key) })
    }
    return sliceForecast(await hit.value, days, hours)
  }

  /** The map's weather layer: current values and the coming hours on a grid over the shown bounds, all positions in one Open-Meteo request. */
  const grid = async (raw: unknown): Promise<GridData> => {
    const value = input(raw)
    const south = bounded(value.south, 90), north = bounded(value.north, 90), west = bounded(value.west, 540), east = bounded(value.east, 540)
    if (north <= south || east <= west || east - west > 720) throw new Error('invalidInput')
    const positions = gridPositions({ south, west, north, east }, GRID_COLUMNS, GRID_ROWS)
    const key = positions.map(position => `${position.latitude.toFixed(2)},${position.longitude.toFixed(2)}`).join(';')
    const hit = recall(grids, key)
    if (hit && Date.now() - hit.at < GRID_TTL) return hit.value
    const query = new URLSearchParams({
      latitude: positions.map(position => position.latitude.toFixed(3)).join(','),
      longitude: positions.map(position => position.longitude.toFixed(3)).join(','),
      current: GRID_VALUES, hourly: GRID_VALUES, forecast_hours: String(GRID_HOURS + 1), timeformat: 'unixtime', timezone: 'GMT'
    })
    const pending = request(`https://${FORECAST_HOST}/v1/forecast?${query}`).then(body => parseGrid(body))
    remember(grids, key, { at: Date.now(), value: pending }, MAX_GRIDS)
    pending.catch(() => { if (grids.get(key)?.value === pending) grids.delete(key) })
    return pending
  }

  // Map tiles: at most six requests at once (a fast pan asks for dozens), the last used 6 MB kept (OpenStreetMap asks clients
  // to cache), and a failed one asked once more.
  let tilesRunning = 0
  const tilesWaiting: (() => void)[] = []
  const tileCache = new Map<string, string>()
  let tileBytes = 0
  const tileSlot = async () => {
    while (tilesRunning >= MAX_TILE_PARALLEL) await new Promise<void>(resolve => tilesWaiting.push(resolve))
    tilesRunning++
    return () => { tilesRunning--; tilesWaiting.shift()?.() }
  }
  /** One 256px map tile as base64 PNG for the page's map; the UI has no network of its own. */
  const tile = async (raw: unknown): Promise<string> => {
    const { z, x, y } = input(raw)
    const whole = (value: unknown, limit: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < limit
    if (!whole(z, MAX_TILE_ZOOM + 1) || !whole(x, 2 ** z) || !whole(y, 2 ** z)) throw new Error('invalidInput')
    const key = `${z}/${x}/${y}`
    const cached = recall(tileCache, key)
    if (cached) return cached
    for (let attempt = 0; ; attempt++) {
      if (disposed) throw new Error('unavailable')
      const release = await tileSlot()
      try {
        const result = await api.network.fetch({ url: `https://${TILE_HOST}/${key}.png`, headers: { 'User-Agent': TILE_CLIENT }, timeoutMs: 10_000, maxResponseBytes: 1_000_000 })
        if (result.status === 200) {
          tileBytes += result.bodyBase64.length - (tileCache.get(key)?.length ?? 0)
          tileCache.set(key, result.bodyBase64)
          while (tileBytes > MAX_TILE_BYTES && tileCache.size > 1) {
            const [oldest, base64] = tileCache.entries().next().value!
            tileCache.delete(oldest)
            tileBytes -= base64.length
          }
          return result.bodyBase64
        }
        if (attempt >= 1 || (result.status !== 429 && result.status < 500)) throw new Error('serviceError')
      } catch (error) {
        if (attempt >= 1 || disposed) throw error instanceof Error && error.message === 'serviceError' ? error : new Error('serviceError')
      } finally { release() }
      await pause(500)
    }
  }

  const offs = [
    api.rpc.handle('map.tile', tile),
    api.rpc.handle('geocode', geocode),
    api.rpc.handle('forecast', forecast),
    api.rpc.handle('weather.grid', grid)
  ]
  return async () => {
    disposed = true
    for (const off of offs) off()
    await Promise.all([...requests].map(id => api.network.cancel(id).catch(() => false)))
    forecasts.clear()
    grids.clear()
    tileCache.clear()
    tileBytes = 0
  }
}
