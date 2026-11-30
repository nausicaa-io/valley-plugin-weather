import { describe, expect, it, vi } from 'vitest'
import type { PluginBackendApi } from '@valley/plugin-sdk'
import { json, parseForecast, parseGrid, parsePlace, register } from '../src/backend/index'
import { gridBounds, gridStep, layerColor, unproject, project } from '../src/layer'
import { GRID_COLUMNS, GRID_HOURS, GRID_POINTS, GRID_ROWS, gridPositions, gridValue, reviveForecast, sliceForecast, unpackGrid, type Forecast, type GridData, beaufort, clockTime, compass, hourLabel, parseWeatherFence, precipitation, pressure, temperature, unitChoice, uvIndex, uvLevel, weatherCode, wind, WMO } from '../src/weather'
import examples from '../src/codeBlockExamples.json'
import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import zh from '../locales/zh-CN.json'

const catalogs = { en, de, es, fr, zh } as Record<string, Record<string, string>>
import { SAMPLE } from './sample'

const base64 = (value: unknown) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64')

describe('weather code block', () => {
  it('reads a place, coordinates and the defaults', () => {
    expect(parseWeatherFence('location: Zürich')).toEqual({ kind: 'weather', target: { kind: 'place', query: 'Zürich' }, name: '', view: 'forecast', days: 7, hours: 24, system: null })
    expect(parseWeatherFence('')).toMatchObject({ kind: 'weather', target: null })
    expect(parseWeatherFence('name: Summit\nlatitude: 45.9763\nlongitude: 7.6586\nview: current\nunits: Imperial')).toEqual({
      kind: 'weather', target: { kind: 'point', latitude: 45.9763, longitude: 7.6586 }, name: 'Summit', view: 'current', days: 7, hours: 24, system: 'imperial'
    })
    expect(parseWeatherFence('location: Bergen\nview: rain')).toMatchObject({ view: 'rain', hours: 12 })
    expect(parseWeatherFence('location: Bern\nview: map')).toMatchObject({ view: 'map', layer: 'temperature' })
    expect(parseWeatherFence('location: Bern\nview: map\nlayer: None')).toMatchObject({ view: 'map', layer: null })
    expect(parseWeatherFence('location: Bern\nview: map\nlayer: radar')).toEqual({ kind: 'error', key: 'fence.badLayer', value: 'radar' })
    expect(parseWeatherFence('city: Tokyo\nview: hourly\nhours: 12\ndays: 16')).toMatchObject({ target: { kind: 'place', query: 'Tokyo' }, view: 'hourly', hours: 12, days: 16 })
  })
  it('refuses malformed blocks with the offending value', () => {
    expect(parseWeatherFence('location: Bern\nview: radar')).toEqual({ kind: 'error', key: 'fence.badView', value: 'radar' })
    expect(parseWeatherFence('location: Bern\ndays: 17')).toEqual({ kind: 'error', key: 'fence.badDays', value: '17' })
    expect(parseWeatherFence('location: Bern\nhours: 0')).toEqual({ kind: 'error', key: 'fence.badHours', value: '0' })
    expect(parseWeatherFence('location: Bern\nunits: kelvin')).toEqual({ kind: 'error', key: 'fence.badUnits', value: 'kelvin' })
    expect(parseWeatherFence('latitude: 91\nlongitude: 8')).toEqual({ kind: 'error', key: 'fence.badCoordinates', value: '91, 8' })
    expect(parseWeatherFence('latitude: 47')).toEqual({ kind: 'error', key: 'fence.badCoordinates', value: '47, ?' })
  })
  it('parses every example and labels it in every locale', () => {
    for (const example of examples.weather) {
      expect(parseWeatherFence(example.code).kind).toBe('weather')
      for (const catalog of Object.values(catalogs)) expect(catalog[example.labelKey]).toBeTruthy()
    }
  })
  it('has the same keys in every catalog, with every weather code and error', () => {
    const keys = Object.keys(en).sort()
    for (const catalog of Object.values(catalogs)) expect(Object.keys(catalog).sort()).toEqual(keys)
    for (const code of Object.keys(WMO)) expect(en).toHaveProperty(`wmo.${code}`)
    for (const key of ['serviceError', 'rateLimit', 'unavailable', 'invalidResponse', 'badRequest', 'fence.noPlace', 'fence.needLocation']) expect(en).toHaveProperty(key)
    for (const value of Object.values(de)) expect(value).not.toMatch(/�/)
  })
})

describe('units and formatting', () => {
  it('converts from the metric answer', () => {
    expect(temperature(-0.4, 'c')).toBe('0°')
    expect(temperature(20, 'f')).toBe('68°')
    expect(temperature(0, 'k')).toBe('273 K')
    expect(wind(36, 'ms')).toBe('10 m/s')
    expect(wind(16.09344, 'mph')).toBe('10 mph')
    expect(wind(18.52, 'kn')).toBe('10 kn')
    expect(wind(30, 'bft')).toBe('5 Bft')
    expect(precipitation(2.34, 'mm')).toBe('2.3 mm')
    expect(precipitation(25.4, 'in')).toBe('1 in')
    expect(pressure(1013.25, 'hpa')).toBe('1013 hPa')
    expect(pressure(1013.25, 'inhg')).toBe('29.92 inHg')
    expect(beaufort(0.5)).toBe(0)
    expect(beaufort(120)).toBe(12)
  })
  it('follows the app units unless the block names a system', () => {
    expect(unitChoice(null, { temperature: 'f', wind: 'kn', precipitation: 'in', pressure: 'bar' })).toEqual({ temperature: 'f', wind: 'kn', precipitation: 'in', pressure: 'bar' })
    expect(unitChoice('metric', { temperature: 'f' })).toEqual({ temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa' })
    expect(unitChoice(null, undefined).temperature).toBe('c')
  })
  it('formats local times, compass points and codes', () => {
    expect(clockTime('2026-11-25T07:40', '24h')).toBe('07:40')
    expect(clockTime('2026-11-25T16:42', '12h')).toBe('4:42 PM')
    expect(hourLabel('2026-11-25T00:00', '12h')).toBe('12 AM')
    expect(compass(16)).toBe('dir.N')
    expect(compass(230)).toBe('dir.SW')
    expect(compass(350)).toBe('dir.N')
    expect(weatherCode(61)).toEqual({ key: 'wmo.61', glyph: 'rain' })
    expect(weatherCode(42).key).toBe('wmo.unknown')
  })
  it('names the WHO UV bands', () => {
    expect([0, 2.4, 2.5, 5, 6, 7.4, 8, 10.4, 11, 14].map(uvLevel)).toEqual(['uv.low', 'uv.low', 'uv.moderate', 'uv.moderate', 'uv.high', 'uv.high', 'uv.veryHigh', 'uv.veryHigh', 'uv.extreme', 'uv.extreme'])
    expect(uvIndex(5.6, key => key)).toBe('6 · uv.high')
    expect(uvIndex(-0.2, key => key)).toBe('0 · uv.low')
  })
})

describe('Open-Meteo answers', () => {
  it('reads UTF-8 bodies', () => {
    expect(json(base64({ name: 'Zürich' }))).toEqual({ name: 'Zürich' })
  })
  it('reads the first geocoding match and no match', () => {
    expect(parsePlace({ results: [{ name: 'Zürich', admin1: 'Zurich', country: 'Switzerland', latitude: 47.36667, longitude: 8.55 }] }))
      .toEqual({ name: 'Zürich', region: 'Zurich', country: 'Switzerland', latitude: 47.36667, longitude: 8.55 })
    expect(parsePlace({ generationtime_ms: 0.3 })).toBeNull()
  })
  it('drops past hours and keeps missing probabilities empty', () => {
    const forecast = parseForecast(SAMPLE, 24)
    expect(forecast.current).toMatchObject({ time: '2026-11-25T09:15', temperature: 1.6, code: 61, isDay: true, windDirection: 16, uv: 0.35 })
    expect(forecast.hourly.map(row => row.uv)).toEqual([0.3, 0.7, null])
    expect(forecast.hourly.map(row => row.time)).toEqual(['2026-11-25T09:00', '2026-11-25T10:00', '2026-11-25T11:00'])
    expect(forecast.hourly[2].precipitationProbability).toBeNull()
    expect(parseForecast(SAMPLE, 1).hourly).toHaveLength(1)
    expect(forecast.daily[0]).toEqual({ date: '2026-11-25', code: 61, max: 4.1, min: -0.4, precipitation: 2.3, precipitationProbability: 80, sunrise: '2026-11-25T07:40', sunset: '2026-11-25T16:42', windMax: 12.4, uvMax: 0.9 })
    expect(() => parseForecast({}, 24)).toThrow('invalidResponse')
  })
})

describe('weather map layer', () => {
  it('spreads the grid over the bounds, north to south, each point at its cell middle', () => {
    const points = gridPositions({ south: 46, west: 6, north: 48, east: 10 }, 4, 2)
    expect(points).toHaveLength(8)
    expect(points[0]).toEqual({ latitude: 47.5, longitude: 6.5 })
    expect(points[7]).toEqual({ latitude: 46.5, longitude: 9.5 })
    expect(gridPositions({ south: 0, west: 170, north: 10, east: 200 }, 3, 1).map(point => point.longitude)).toEqual([175, -175, -165])
  })
  it('snaps the grid bounds to round steps so small pans ask the same grid', () => {
    const view = { zoom: 7, ...project(47.37, 8.55, 7) }
    const a = gridBounds(view, 800, 420), b = gridBounds({ ...view, x: view.x + 5, y: view.y - 3 }, 800, 420)
    expect(a).toEqual(b)
    expect(a.east - a.west).toBeCloseTo(gridStep((a.east - a.west) / GRID_COLUMNS) * GRID_COLUMNS)
    expect(a.north).toBeGreaterThanOrEqual(unproject(view.x, view.y - 210, 7).latitude)
    expect(a.west).toBeLessThanOrEqual(unproject(view.x - 400, view.y, 7).longitude)
    expect(gridStep(0.3)).toBe(0.5)
    expect(GRID_ROWS * GRID_COLUMNS).toBeLessThanOrEqual(80)
  })
  it('colours each layer from its stops and leaves dry or clear areas transparent', () => {
    expect(layerColor('precipitation', 0)[3]).toBe(0)
    expect(layerColor('cloud', 0)[3]).toBe(0)
    expect(layerColor('temperature', -40)).toEqual(layerColor('temperature', -20))
    expect(layerColor('temperature', 2.5)[2]).toBeCloseTo((210 + 140) / 2)
    expect(layerColor('wind', 5)[3]).toBeLessThan(0.1)
    expect(layerColor('precipitation', 0.05)[3]).toBe(0)
  })
  it('reads Open-Meteo answers for every position as packed frames: now, then the coming hours', () => {
    const hourly = { time: [3600, 7200, 10800], temperature_2m: [4, 6, 7], precipitation: [0, 0.4, 1], wind_speed_10m: [10, 11, 12], wind_direction_10m: [200, 210, 220], cloud_cover: [70, 90, null] }
    const data = parseGrid([{ current: { time: 5400, temperature_2m: 5, precipitation: 0.2, wind_speed_10m: 12, wind_direction_10m: 270, cloud_cover: 80 }, hourly }, { current: { time: 5400 } }])
    expect(data.times).toEqual([5400_000, 7200_000, 10800_000])
    expect(data.values).toBeInstanceOf(Uint8Array)
    expect(data.values.byteLength).toBe(5 * 3 * GRID_POINTS * 8)
    const grid = unpackGrid(data)
    const series = (key: 'temperature' | 'precipitation' | 'wind' | 'windDirection' | 'cloud', point: number) => [0, 1, 2].map(frame => gridValue(grid, key, frame, point))
    expect(series('temperature', 0)).toEqual([5, 6, 7])
    expect(series('precipitation', 0)).toEqual([0.2, 0.4, 1])
    expect(series('wind', 0)).toEqual([12, 11, 12])
    expect(series('windDirection', 0)).toEqual([270, 210, 220])
    expect(series('cloud', 0)).toEqual([80, 90, null])
    expect(series('temperature', 1)).toEqual([null, null, null])
    expect(series('temperature', GRID_POINTS - 1)).toEqual([null, null, null])
    expect(gridValue(unpackGrid(parseGrid({ current: { time: 0, temperature_2m: 1 } })), 'temperature', 0, 0)).toBe(1)
    expect(() => parseGrid({})).toThrow('invalidResponse')
  })
  it('unpacks a grid from bytes at any offset and refuses a short one', () => {
    const values = new Float64Array(5 * 2 * GRID_POINTS).map((_, index) => index)
    const shifted = new Uint8Array(values.byteLength + 3)
    shifted.set(new Uint8Array(values.buffer), 3)
    const grid = unpackGrid({ times: [0, 1], values: shifted.subarray(3) })
    expect(gridValue(grid, 'temperature', 1, 4)).toBe(GRID_POINTS + 4)
    expect(gridValue(grid, 'cloud', 0, 0)).toBe(4 * 2 * GRID_POINTS)
    expect(() => unpackGrid({ times: [0, 1, 2], values: new Uint8Array(values.buffer) })).toThrow('invalidResponse')
  })
})

describe('forecast transport', () => {
  it('cuts the days and hours a view shows from the full forecast, and keeps it whole when it holds no more', () => {
    const full = parseForecast(SAMPLE, 48)
    expect(sliceForecast(full, 16, 48)).toBe(full)
    const cut = sliceForecast(full, 1, 2)
    expect(cut.daily).toHaveLength(1)
    expect(cut.hourly.map(row => row.time)).toEqual(full.hourly.slice(0, 2).map(row => row.time))
    expect(cut.current).toBe(full.current)
  })
  it('turns a value Open-Meteo left out into null for the UI channel and back into NaN for the views', () => {
    const forecast = parseForecast({ ...SAMPLE, current: { ...SAMPLE.current, relative_humidity_2m: null } }, 24)
    expect(Number.isNaN(forecast.current.humidity)).toBe(true)
    const sent = JSON.parse(JSON.stringify(forecast)) as Forecast
    expect(sent.current.humidity).toBeNull()
    expect(sent.hourly[0].apparent).toBeNull()
    const revived = reviveForecast(sent)
    expect(Number.isNaN(revived.current.humidity)).toBe(true)
    expect(Number.isNaN(reviveForecast(JSON.parse(JSON.stringify(parseForecast({ ...SAMPLE, current: { ...SAMPLE.current, uv_index: null } }, 24)))).current.uv)).toBe(true)
    expect(Number.isNaN(revived.hourly[0].apparent)).toBe(true)
    expect(revived.current.temperature).toBe(forecast.current.temperature)
    expect(revived.daily).toEqual(forecast.daily)
  })
})

describe('backend', () => {
  function backend(answer: (url: string) => { status: number; body: unknown }) {
    const handlers = new Map<string, (payload: unknown) => unknown>()
    const store = new Map<string, unknown>()
    const urls: string[] = []
    const api = {
      rpc: { handle: (name: string, fn: (payload: unknown) => unknown) => { handlers.set(name, fn); return () => handlers.delete(name) } },
      network: {
        fetch: vi.fn(async ({ url }: { url: string }) => { urls.push(url); const { status, body } = answer(url); return { status, headers: {}, bodyBase64: base64(body) } }),
        cancel: vi.fn(async () => true)
      },
      cache: { get: async (ns: string, key: string) => store.get(`${ns}/${key}`), set: async (ns: string, key: string, value: unknown) => { store.set(`${ns}/${key}`, value) } }
    }
    const dispose = register(api as unknown as PluginBackendApi, { rateLimitPauseMs: 0 })
    return { call: (name: string, payload: unknown) => Promise.resolve(handlers.get(name)!(payload)), urls, dispose, handlers, api }
  }

  it('geocodes once per query and language, and remembers a miss', async () => {
    const host = backend(url => url.includes('Nowhere') ? { status: 200, body: {} } : { status: 200, body: { results: [{ name: 'Zürich', country: 'Schweiz', latitude: 47.37, longitude: 8.55 }] } })
    expect(await host.call('geocode', { query: 'Zürich', language: 'de' })).toMatchObject({ name: 'Zürich', country: 'Schweiz' })
    await host.call('geocode', { query: ' zürich ', language: 'de' })
    expect(await host.call('geocode', { query: 'Nowhere', language: 'xx' })).toBeNull()
    expect(await host.call('geocode', { query: 'Nowhere', language: 'xx' })).toBeNull()
    expect(host.urls).toHaveLength(2)
    expect(host.urls[0]).toMatch(/^https:\/\/geocoding-api\.open-meteo\.com\/v1\/search\?name=Z%C3%BCrich&count=1&language=de&format=json$/)
    expect(host.urls[1]).toContain('language=en')
  })
  it('asks a failed map tile once more and keeps the tiles it has', async () => {
    let calls = 0
    const host = backend(url => { calls++; return url.includes('tile.openstreetmap.org') && calls === 1 ? { status: 503, body: {} } : { status: 200, body: 'png' } })
    const first = await host.call('map.tile', { z: 3, x: 1, y: 2 })
    expect(first).toBeTruthy()
    await host.call('map.tile', { z: 3, x: 1, y: 2 })
    expect(host.urls.filter(url => url.endsWith('/3/1/2.png'))).toHaveLength(2)
    await expect(host.call('map.tile', { z: 3, x: 9, y: 0 })).rejects.toThrow('invalidInput')
  })
  it('asks the whole weather grid in one request and caches it', async () => {
    const host = backend(() => ({ status: 200, body: Array.from({ length: GRID_COLUMNS * GRID_ROWS }, () => ({ current: { time: 100, temperature_2m: 3 }, hourly: { time: [3600], temperature_2m: [4] } })) }))
    const bounds = { south: 46, west: 6, north: 48, east: 10 }
    const data = await host.call('weather.grid', bounds) as GridData
    await host.call('weather.grid', bounds)
    expect(gridValue(unpackGrid(data), 'temperature', 1, GRID_POINTS - 1)).toBe(4)
    expect(data.times).toEqual([100_000, 3600_000])
    expect(host.urls).toHaveLength(1)
    const url = new URL(host.urls[0])
    expect(url.host).toBe('api.open-meteo.com')
    expect(url.searchParams.get('latitude')!.split(',')).toHaveLength(GRID_COLUMNS * GRID_ROWS)
    expect(url.searchParams.get('current')).toBe('temperature_2m,precipitation,wind_speed_10m,wind_direction_10m,cloud_cover')
    expect(url.searchParams.get('hourly')).toBe(url.searchParams.get('current'))
    expect(url.searchParams.get('forecast_hours')).toBe(String(GRID_HOURS + 1))
    expect(url.searchParams.get('timeformat')).toBe('unixtime')
    await expect(host.call('weather.grid', { south: 48, west: 6, north: 46, east: 10 })).rejects.toThrow('invalidInput')
  })
  it('asks one full forecast per place in metric units with the local time zone and cuts every size from it', async () => {
    const host = backend(() => ({ status: 200, body: SAMPLE }))
    const first = await host.call('forecast', { latitude: 47.3769, longitude: 8.5417, days: 1, hours: 2 }) as Forecast
    const full = await host.call('forecast', { latitude: 47.3769, longitude: 8.5417, days: 16, hours: 48 }) as Forecast
    await host.call('forecast', { latitude: 47.3769, longitude: 8.5417 })
    expect(host.urls).toHaveLength(1)
    const url = new URL(host.urls[0])
    expect(url.host).toBe('api.open-meteo.com')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('forecast_days')).toBe('16')
    expect(url.searchParams.get('forecast_hours')).toBe('49')
    expect(url.searchParams.has('temperature_unit')).toBe(false)
    expect(first).toMatchObject({ timezone: 'Europe/Zurich' })
    expect(first.daily).toHaveLength(1)
    expect(first.hourly).toHaveLength(2)
    expect(full.daily).toHaveLength(2)
    expect(full.hourly).toHaveLength(3)
    // SAMPLE has no hourly feels-like values: they cross the channel as null, never as NaN.
    expect(full.hourly[0].apparent).toBeNull()
    expect(JSON.stringify(full)).not.toContain('NaN')
  })
  it('keeps at most a hundred places, dropping the least recently asked', async () => {
    const host = backend(() => ({ status: 200, body: SAMPLE }))
    for (let index = 0; index < 101; index++) await host.call('forecast', { latitude: index / 2, longitude: 2 })
    await host.call('forecast', { latitude: 50, longitude: 2 })
    expect(host.urls).toHaveLength(101)
    await host.call('forecast', { latitude: 0, longitude: 2 })
    expect(host.urls).toHaveLength(102)
  })
  it('names rate limits and refuses bad input', async () => {
    const host = backend(() => ({ status: 429, body: {} }))
    await expect(host.call('forecast', { latitude: 1, longitude: 2 })).rejects.toThrow('rateLimit')
    expect(host.urls).toHaveLength(2)
    await expect(host.call('forecast', { latitude: 1, longitude: 2 })).rejects.toThrow('rateLimit')
    expect(host.urls).toHaveLength(4)
    await expect(host.call('forecast', { latitude: 95, longitude: 2 })).rejects.toThrow('invalidInput')
    await expect(host.call('forecast', { latitude: 1, longitude: 2, days: 17 })).rejects.toThrow('invalidInput')
    await expect(host.call('geocode', { query: '' })).rejects.toThrow('invalidInput')
  })
  it('asks a 429 once more and runs at most two requests at once', async () => {
    let calls = 0
    const host = backend(() => ({ status: ++calls === 1 ? 429 : 200, body: SAMPLE }))
    expect(await host.call('forecast', { latitude: 1, longitude: 2 })).toMatchObject({ timezone: 'Europe/Zurich' })
    expect(host.urls).toHaveLength(2)
    let open = 0, most = 0
    const gate = backend(() => ({ status: 200, body: SAMPLE }))
    const slow = vi.fn(async () => { open++; most = Math.max(most, open); await new Promise(r => setTimeout(r, 5)); open--; return { status: 200, headers: {}, bodyBase64: base64(SAMPLE) } })
    gate.api.network.fetch = slow
    await Promise.all([1, 2, 3, 4, 5, 6].map(latitude => gate.call('forecast', { latitude, longitude: 2 })))
    expect(slow).toHaveBeenCalledTimes(6)
    expect(most).toBe(2)
  })
  it('removes its handlers on unload', async () => {
    const host = backend(() => ({ status: 200, body: SAMPLE }))
    await host.dispose()
    expect(host.handlers.size).toBe(0)
  })
})
