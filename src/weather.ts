import { parseFenceParams } from '@valley/plugin-sdk/fenceParams'

export const MAX_DAYS = 16
export const MAX_HOURS = 48

type WeatherView = 'forecast' | 'current' | 'hourly' | 'daily' | 'chip' | 'mini' | 'week' | 'rain' | 'sun' | 'wind' | 'uv' | 'map'

export type WeatherTarget =
  | { kind: 'place'; query: string }
  | { kind: 'point'; latitude: number; longitude: number }
  | { kind: 'saved'; place: Place }

export type WeatherFence =
  | { kind: 'weather'; target: WeatherTarget | null; name: string; view: WeatherView; days: number; hours: number; system: 'metric' | 'imperial' | null; layer?: FenceLayer | null }
  | { kind: 'error'; key: string; value?: string }

export interface Place { name: string; region: string; country: string; latitude: number; longitude: number }

interface CurrentWeather {
  time: string
  temperature: number
  apparent: number
  humidity: number
  precipitation: number
  code: number
  isDay: boolean
  pressure: number
  wind: number
  gusts: number
  windDirection: number
  /** UV index now; NaN when Open-Meteo has none. */
  uv: number
}
export interface HourWeather { time: string; temperature: number; apparent: number; precipitationProbability: number | null; precipitation: number | null; code: number; isDay: boolean; wind: number | null; uv: number | null }
export interface DayWeather {
  date: string
  code: number
  max: number
  min: number
  precipitation: number
  precipitationProbability: number | null
  sunrise: string
  sunset: string
  windMax: number
  uvMax: number | null
}
export const GRID_COLUMNS = 10
export const GRID_ROWS = 7
/** Frames of the layer's forecast animation after "now". */
export const GRID_HOURS = 24
export const GRID_POINTS = GRID_COLUMNS * GRID_ROWS
/** The values of the map's weather layer, in Open-Meteo's metric units (°C, mm per hour, km/h, degrees, %). */
export const GRID_SERIES = ['temperature', 'precipitation', 'wind', 'windDirection', 'cloud'] as const
export type GridSeries = (typeof GRID_SERIES)[number]

/**
 * The weather layer as the backend answers it: the frame times (ms since the epoch; the first is now) and every value as
 * float64 bytes, series by series (`GRID_SERIES`), then frame by frame, then point by point (rows north to south), NaN where
 * Open-Meteo has none. One byte array crosses the sandbox in a single piece; 8 750 separate numbers cost ten times as much.
 */
export interface GridData { times: number[]; values: Uint8Array }
/** The weather layer as the map reads it. */
export interface Grid { times: number[]; series: Record<GridSeries, Float64Array> }

export function unpackGrid(data: GridData): Grid {
  const frames = data.times.length, size = frames * GRID_POINTS
  const bytes = data.values.byteOffset % 8 ? data.values.slice() : data.values
  if (bytes.byteLength !== size * GRID_SERIES.length * 8) throw new Error('invalidResponse')
  const all = new Float64Array(bytes.buffer, bytes.byteOffset, size * GRID_SERIES.length)
  return { times: data.times, series: Object.fromEntries(GRID_SERIES.map((key, index) => [key, all.subarray(index * size, (index + 1) * size)])) as Record<GridSeries, Float64Array> }
}
/** One value of the layer, or null where Open-Meteo has none. */
export function gridValue(grid: Grid, series: GridSeries, frame: number, point: number): number | null {
  const value = grid.series[series][frame * GRID_POINTS + point]
  return Number.isNaN(value) || value === undefined ? null : value
}

/** The grid positions spread over a map view's bounds, rows from north to south, each at its cell's middle. */
export function gridPositions(bounds: { south: number; west: number; north: number; east: number }, columns = GRID_COLUMNS, rows = GRID_ROWS): { latitude: number; longitude: number }[] {
  const out: { latitude: number; longitude: number }[] = []
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const latitude = bounds.north - (row + 0.5) * (bounds.north - bounds.south) / rows
      let longitude = bounds.west + (column + 0.5) * (bounds.east - bounds.west) / columns
      longitude = ((longitude + 540) % 360) - 180
      out.push({ latitude: Math.round(latitude * 1000) / 1000, longitude: Math.round(longitude * 1000) / 1000 })
    }
  }
  return out
}

/** One Open-Meteo answer in its metric units (°C, km/h, mm, hPa); the view converts. A value Open-Meteo left out is NaN. */
export interface Forecast {
  latitude: number
  longitude: number
  /** Metres above sea level of the grid cell Open-Meteo answered for, when it says. */
  elevation: number | null
  timezone: string
  current: CurrentWeather
  hourly: HourWeather[]
  daily: DayWeather[]
}

/** Every view asks a place's forecast at this size once and shows the part it needs (`sliceForecast`). */
export const FORECAST_DAYS = MAX_DAYS
export const FORECAST_HOURS = MAX_HOURS

/** The first `days` days and `hours` hours of a forecast; the same object when it holds no more. */
export function sliceForecast(forecast: Forecast, days: number, hours: number): Forecast {
  if (forecast.daily.length <= days && forecast.hourly.length <= hours) return forecast
  return { ...forecast, daily: forecast.daily.slice(0, days), hourly: forecast.hourly.slice(0, hours) }
}

/**
 * A forecast as it arrives from the backend. The UI channel carries only finite numbers, so the backend sends a value
 * Open-Meteo left out as null (`JSON` turns NaN into null); here it becomes NaN again, which the views already handle.
 */
export function reviveForecast(raw: Forecast): Forecast {
  const n = (value: number | null) => value ?? Number.NaN
  const c = raw.current
  return {
    ...raw,
    current: { ...c, temperature: n(c.temperature), apparent: n(c.apparent), humidity: n(c.humidity), precipitation: n(c.precipitation), code: n(c.code), pressure: n(c.pressure), wind: n(c.wind), gusts: n(c.gusts), windDirection: n(c.windDirection), uv: n(c.uv) },
    hourly: raw.hourly.map(row => ({ ...row, temperature: n(row.temperature), apparent: n(row.apparent), code: n(row.code) })),
    daily: raw.daily.map(row => ({ ...row, code: n(row.code), max: n(row.max), min: n(row.min), precipitation: n(row.precipitation), windMax: n(row.windMax) }))
  }
}

const VIEWS: readonly WeatherView[] = ['forecast', 'current', 'hourly', 'daily', 'chip', 'mini', 'week', 'rain', 'sun', 'wind', 'uv', 'map']
/** The map block's weather layers (as in `src/layer.ts`), or none for the plain map. */
const FENCE_LAYERS = ['temperature', 'precipitation', 'wind', 'cloud'] as const
export type FenceLayer = (typeof FENCE_LAYERS)[number]

function count(raw: string | undefined, fallback: number, maximum: number): number | null {
  if (raw === undefined || !raw.trim()) return fallback
  const value = Number(raw.trim())
  return Number.isInteger(value) && value >= 1 && value <= maximum ? value : null
}
function coordinate(raw: string, limit: number): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return null
  const value = Number(raw)
  return Math.abs(value) <= limit ? value : null
}

/**
 * ```weather``` fence: `location` (a place name) or `latitude` + `longitude`, else the
 * home place; `view` forecast (current plus days), current, hourly or daily;
 * `days` 1–16 (default 7), `hours` 1–48 (default 24), `name` a title, `units` metric or imperial.
 */
export function parseWeatherFence(code: string): WeatherFence {
  const params = parseFenceParams(code)
  const value = (key: string) => (params.values[key] ?? '').trim()
  const rawView = value('view').toLowerCase()
  if (rawView && !VIEWS.includes(rawView as WeatherView)) return { kind: 'error', key: 'fence.badView', value: value('view') }
  const view = (rawView || 'forecast') as WeatherView
  const days = count(params.values.days, 7, MAX_DAYS)
  if (days === null) return { kind: 'error', key: 'fence.badDays', value: value('days') }
  const hours = count(params.values.hours, view === 'rain' ? 12 : 24, MAX_HOURS)
  if (hours === null) return { kind: 'error', key: 'fence.badHours', value: value('hours') }
  const rawUnits = value('units').toLowerCase()
  if (rawUnits && rawUnits !== 'metric' && rawUnits !== 'imperial') return { kind: 'error', key: 'fence.badUnits', value: value('units') }
  const rawLayer = value('layer').toLowerCase()
  if (rawLayer && rawLayer !== 'none' && !FENCE_LAYERS.includes(rawLayer as FenceLayer)) return { kind: 'error', key: 'fence.badLayer', value: value('layer') }
  const layer = rawLayer === 'none' ? null : (rawLayer || 'temperature') as FenceLayer
  const lat = value('latitude') || value('lat'), lon = value('longitude') || value('lon')
  let target: WeatherTarget | null = null
  if (lat || lon) {
    const latitude = coordinate(lat, 90), longitude = coordinate(lon, 180)
    if (latitude === null || longitude === null) return { kind: 'error', key: 'fence.badCoordinates', value: `${lat || '?'}, ${lon || '?'}` }
    target = { kind: 'point', latitude, longitude }
  } else {
    const query = value('location') || value('city') || value('place')
    if (query.length > 100) return { kind: 'error', key: 'fence.badLocation', value: `${query.slice(0, 40)}…` }
    if (query) target = { kind: 'place', query }
  }
  return { kind: 'weather', target, name: value('name') || value('title'), view, days, hours, system: rawUnits ? rawUnits as 'metric' | 'imperial' : null, ...(view === 'map' ? { layer } : {}) }
}

/** The WHO UV index band of a value (rounded first), as a catalog key: 0–2 low, 3–5 moderate, 6–7 high, 8–10 very high, 11+ extreme. */
export function uvLevel(index: number): string {
  const value = Math.round(index)
  return value <= 2 ? 'uv.low' : value <= 5 ? 'uv.moderate' : value <= 7 ? 'uv.high' : value <= 10 ? 'uv.veryHigh' : 'uv.extreme'
}
/** A UV index with its band: "3 · Moderate". */
export const uvIndex = (index: number, t: (key: string) => string) => `${Math.max(0, Math.round(index))} · ${t(uvLevel(index))}`

export type Glyph = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'freezing' | 'snow' | 'showers' | 'snowShowers' | 'thunder'

/** WMO weather interpretation codes as Open-Meteo documents them. */
export const WMO: Readonly<Record<number, { key: string; glyph: Glyph }>> = {
  0: { key: 'wmo.0', glyph: 'clear' },
  1: { key: 'wmo.1', glyph: 'partly' },
  2: { key: 'wmo.2', glyph: 'partly' },
  3: { key: 'wmo.3', glyph: 'cloudy' },
  45: { key: 'wmo.45', glyph: 'fog' },
  48: { key: 'wmo.48', glyph: 'fog' },
  51: { key: 'wmo.51', glyph: 'drizzle' },
  53: { key: 'wmo.53', glyph: 'drizzle' },
  55: { key: 'wmo.55', glyph: 'drizzle' },
  56: { key: 'wmo.56', glyph: 'freezing' },
  57: { key: 'wmo.57', glyph: 'freezing' },
  61: { key: 'wmo.61', glyph: 'rain' },
  63: { key: 'wmo.63', glyph: 'rain' },
  65: { key: 'wmo.65', glyph: 'rain' },
  66: { key: 'wmo.66', glyph: 'freezing' },
  67: { key: 'wmo.67', glyph: 'freezing' },
  71: { key: 'wmo.71', glyph: 'snow' },
  73: { key: 'wmo.73', glyph: 'snow' },
  75: { key: 'wmo.75', glyph: 'snow' },
  77: { key: 'wmo.77', glyph: 'snow' },
  80: { key: 'wmo.80', glyph: 'showers' },
  81: { key: 'wmo.81', glyph: 'showers' },
  82: { key: 'wmo.82', glyph: 'showers' },
  85: { key: 'wmo.85', glyph: 'snowShowers' },
  86: { key: 'wmo.86', glyph: 'snowShowers' },
  95: { key: 'wmo.95', glyph: 'thunder' },
  96: { key: 'wmo.96', glyph: 'thunder' },
  99: { key: 'wmo.99', glyph: 'thunder' }
}
export const weatherCode = (code: number) => WMO[code] ?? { key: 'wmo.unknown', glyph: 'cloudy' as Glyph }

/** The last sky seen for each place (any loaded forecast: sidebar rows, pins, pages), so a Weather tab shows it the moment it opens. */
export const lastSky = new Map<string, { code: number; isDay: boolean }>()
export const skyKey = (point: { latitude: number; longitude: number }) => `${point.latitude.toFixed(4)},${point.longitude.toFixed(4)}`

export interface UnitChoice { temperature: string; wind: string; precipitation: string; pressure: string }
const METRIC: UnitChoice = { temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa' }
const IMPERIAL: UnitChoice = { temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg' }

/** The fence's `units`, else the app's Units preference, else metric. */
export function unitChoice(system: 'metric' | 'imperial' | null, app: unknown): UnitChoice {
  if (system) return system === 'imperial' ? IMPERIAL : METRIC
  const units = app && typeof app === 'object' ? app as Record<string, unknown> : {}
  const pick = (key: keyof UnitChoice) => typeof units[key] === 'string' ? units[key] as string : METRIC[key]
  return { temperature: pick('temperature'), wind: pick('wind'), precipitation: pick('precipitation'), pressure: pick('pressure') }
}

const round = (value: number, digits = 0) => { const factor = 10 ** digits; const result = Math.round(value * factor) / factor; return Object.is(result, -0) ? 0 : result }

export function temperature(celsius: number, unit: string): string {
  if (unit === 'f') return `${round(celsius * 9 / 5 + 32)}°`
  if (unit === 'k') return `${round(celsius + 273.15)} K`
  return `${round(celsius)}°`
}
export const temperatureSymbol = (unit: string) => unit === 'f' ? '°F' : unit === 'k' ? 'K' : '°C'

/** Beaufort number of a speed in km/h. */
export function beaufort(kmh: number): number {
  const limits = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]
  const index = limits.findIndex(limit => kmh < limit)
  return index === -1 ? 12 : index
}
export function wind(kmh: number, unit: string): string {
  switch (unit) {
    case 'ms': return `${round(kmh / 3.6, 1)} m/s`
    case 'fts': return `${round(kmh / 1.09728)} ft/s`
    case 'mph': return `${round(kmh / 1.609344)} mph`
    case 'kn': return `${round(kmh / 1.852)} kn`
    case 'bft': return `${beaufort(kmh)} Bft`
    default: return `${round(kmh)} km/h`
  }
}
export function precipitation(mm: number, unit: string): string {
  return unit === 'in' ? `${round(mm / 25.4, 2)} in` : `${round(mm, 1)} mm`
}
export function pressure(hpa: number, unit: string): string {
  switch (unit) {
    case 'bar': return `${round(hpa / 1000, 3)} bar`
    case 'inhg': return `${round(hpa / 33.8639, 2)} inHg`
    case 'psi': return `${round(hpa / 68.9476, 1)} psi`
    default: return `${round(hpa)} hPa`
  }
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
/** The compass point a wind blows from, as a catalog key (`dir.N` …). */
export const compass = (degrees: number) => `dir.${COMPASS[Math.round(((degrees % 360) + 360) % 360 / 45) % 8]}`

/** `HH:MM` (or 12-hour) of an Open-Meteo local time such as `2026-11-25T07:40`. */
export function clockTime(local: string, format: '24h' | '12h'): string {
  const match = /T(\d{2}):(\d{2})/.exec(local)
  if (!match) return ''
  if (format === '24h') return `${match[1]}:${match[2]}`
  const hour = Number(match[1])
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`
}
/** The hour alone, for the hourly strip. */
export function hourLabel(local: string, format: '24h' | '12h'): string {
  const match = /T(\d{2}):/.exec(local)
  if (!match) return ''
  const hour = Number(match[1])
  return format === '24h' ? match[1] : `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
}
/** Short weekday of a `YYYY-MM-DD` date in the app language. */
export function weekday(date: string, language: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)))
}

const text = (value: unknown, limit = 120) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const finite = (value: unknown, limit: number) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit

/** A saved place from settings, or null when it is not one. */
export function savedPlace(raw: unknown): Place | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  const name = text(value.name)
  if (!name || !finite(value.latitude, 90) || !finite(value.longitude, 180)) return null
  return { name, region: text(value.region), country: text(value.country), latitude: value.latitude as number, longitude: value.longitude as number }
}
/** The saved places in their order, without broken entries or two at the same spot. */
export function savedPlaces(raw: unknown): Place[] {
  const out: Place[] = []
  for (const entry of Array.isArray(raw) ? raw : []) {
    const place = savedPlace(entry)
    if (place && !out.some(other => samePlace(other, place))) out.push(place)
  }
  return out.slice(0, 50)
}
/** Two places closer than about a kilometre are the same. */
export const samePlace = (a: Place, b: Place) => Math.abs(a.latitude - b.latitude) < 0.01 && Math.abs(a.longitude - b.longitude) < 0.01
/** A place as its title and the rest: "Zürich" · "Zurich, Switzerland". */
export function placeDetails(place: Place): string {
  const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return [place.region && fold(place.region) !== fold(place.name) ? place.region : '', place.country].filter(Boolean).join(', ')
}

/** A picked address suggestion as a weather place: its own name, else its city, else the first part of its text. */
export function placeFromAddress(value: { text: string; place?: { name?: string; city?: string; region?: string; country?: string; latitude: number; longitude: number } } | null): Place | null {
  const picked = value?.place
  if (!picked) return null
  const name = text(picked.name) || text(picked.city) || text(value.text.split(',')[0])
  return savedPlace({ name, region: picked.region ?? '', country: picked.country ?? '', latitude: picked.latitude, longitude: picked.longitude })
}
