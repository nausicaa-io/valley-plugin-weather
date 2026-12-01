/**
 * ```weather``` code block: live weather from Open-Meteo in a note.
 *
 *   ```weather
 *   location: Zürich      (a place name; or latitude + longitude; omit for the home place)
 *   view: forecast        (forecast = now, the next hours and the days; current, hourly or daily;
 *                          small blocks (30 Nov): chip, mini, week, rain, sun, wind or uv; map)
 *   layer: temperature    (map only: temperature, precipitation, wind, cloud or none)
 *   days: 7               (1–16)
 *   hours: 24             (1–48; 12 for rain)
 *   name: Office          (optional title)
 *   units: imperial       (optional; otherwise Settings → Preferences → Units)
 *   ```
 *
 * The block refreshes every 15 minutes while its note is shown, and tries a failed load again after a minute. Only what Open-Meteo supplies is shown.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import codeBlockExamples from './codeBlockExamples.json'
import { DROP, glyphShapes, MINUS, PAUSE, PIN, PLAY, PLUS, SUNRISE, SUNSET, TARGET, UMBRELLA, WIND, WIND_ARROW, type Shape } from './icons'
import { createWeatherMap } from './map'
import { daylight } from './details'
import { forecastStore } from './forecasts'
import { geocodePlace } from './places'
import {
  uvIndex, clockTime, compass, hourLabel, parseWeatherFence, savedPlace, precipitation, pressure, sliceForecast, temperature, temperatureSymbol, unitChoice, weatherCode, weekday, wind,
  type DayWeather, type Forecast, type HourWeather, type Place, type UnitChoice, type WeatherFence, type WeatherTarget
} from './weather'

const REFRESH_MS = 15 * 60_000
const RETRY_MS = 60_000
const HOME_REFRESH_MS = 10 * 60_000
/** The compact blocks: the full width of the note with one part of the forecast and a slimmer head (the chip stays one line). */
const SMALL_VIEWS = new Set(['mini', 'week', 'rain', 'sun', 'wind', 'uv'])
const SUN = glyphShapes('clear', true)

export const FENCE_CSS = `
.weather-fence { container-type: inline-size; margin: 0.75em 0; border: 1px solid var(--border-light); border-radius: var(--radius); background: var(--container-color); overflow: hidden; font-size: var(--small-font-size); color: var(--text-color); --weather-mask-bg: var(--container-color); }
.weather-svg { display: block; flex: none; }
.weather-svg .weather-mask { fill: var(--weather-mask-bg, var(--container-color)); }
.weather-svg .weather-dot { fill: currentColor; stroke: none; }
.weather-fence-head { display: flex; align-items: baseline; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--border-light); }
.weather-fence-title { font-weight: 600; color: var(--title-color); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-fence-place { color: var(--text-secondary); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-fence-sub { margin-left: auto; flex: none; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.weather-fence-now { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; padding: 12px; border-bottom: 1px solid var(--border-light); }
.weather-fence-now:last-child { border-bottom: none; }
.weather-fence-main { display: flex; align-items: center; gap: 12px; }
.weather-fence-temp { font-size: 2.2rem; line-height: 1; font-weight: 300; color: var(--title-color); font-variant-numeric: tabular-nums; }
.weather-fence-desc { display: grid; gap: 2px; }
.weather-fence-desc b { font-weight: 600; color: var(--title-color); }
.weather-fence-quiet { color: var(--text-secondary); }
.weather-fence-facts { display: grid; grid-template-columns: repeat(2, max-content); gap: 4px 16px; margin-left: auto; }
.weather-fence-fact { display: flex; align-items: center; gap: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.weather-fence-fact > span:first-child { color: var(--text-secondary); }
.weather-fence-hours { display: flex; overflow-x: auto; border-bottom: 1px solid var(--border-light); scrollbar-width: thin; }
.weather-fence-hours:last-child { border-bottom: none; }
.weather-fence-hour { flex: 1 0 52px; display: grid; justify-items: center; align-content: start; gap: 4px; padding: 8px 4px; font-variant-numeric: tabular-nums; }
.weather-fence-hour b { font-weight: 600; color: var(--title-color); }
.weather-fence-pop { color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); min-height: 1.2em; }
.weather-fence-days { display: grid; grid-template-columns: max-content max-content minmax(3.2em, max-content) max-content minmax(60px, 1fr) max-content; column-gap: 10px; }
.weather-fence-day { display: contents; }
.weather-fence-day > span { padding: 6px 0; border-bottom: 1px solid var(--border-light); display: flex; align-items: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
.weather-fence-day:last-child > span { border-bottom: none; }
.weather-fence-day > span:first-child { padding-left: 12px; min-width: 3.5em; }
.weather-fence-day > span:last-child { padding-right: 12px; justify-content: flex-end; }
.weather-fence-day .weather-fence-min { color: var(--text-secondary); justify-content: flex-end; }
.weather-fence-bar { position: relative; width: 100%; height: 4px; border-radius: 2px; background: var(--border-light); }
.weather-fence-bar > i { position: absolute; top: 0; bottom: 0; border-radius: 2px; background: var(--text-secondary); }
.weather-fence-foot { display: flex; gap: 8px; padding: 6px 12px; border-top: 1px solid var(--border-light); color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); }
.weather-fence-foot a { color: inherit; }
.weather-fence-empty { padding: 10px 12px; color: var(--text-secondary); }
.weather-fence-small .weather-fence-head { padding: 5px 10px; }
.weather-fence-small .weather-fence-foot { padding: 3px 10px; }
.weather-fence-small .weather-fence-empty { padding: 8px 10px; }
.weather-fence-mini { display: flex; align-items: center; gap: 10px; padding: 8px 10px; }
.weather-fence-mini .weather-fence-temp { font-size: 1.6rem; }
.weather-fence-week .weather-fence-hour { flex-basis: 40px; padding: 6px 2px; }
.weather-fence-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px 18px; padding: 8px 10px; }
.weather-fence-stat { display: flex; align-items: center; gap: 8px; min-width: 0; }
.weather-fence-stat > div { display: grid; gap: 1px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.weather-fence-stat b { font-weight: 600; color: var(--title-color); }
.weather-fence-rain { display: grid; gap: 6px; padding: 8px 10px; }
.weather-fence-rain-sum { display: flex; align-items: center; gap: 6px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.weather-fence-rain-bars { display: flex; gap: 4px; align-items: flex-end; }
.weather-fence-rain-col { flex: 1 1 0; min-width: 0; display: grid; gap: 4px; justify-items: center; }
.weather-fence-rain-value { height: 1.2em; white-space: nowrap; color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); font-variant-numeric: tabular-nums; }
.weather-fence-rain-bar { position: relative; width: 100%; height: 44px; border-bottom: 1px solid var(--border-light); }
.weather-fence-rain-bar > i { position: absolute; left: 50%; bottom: 0; width: min(14px, 60%); transform: translateX(-50%); border-radius: 3px 3px 0 0; background: var(--accent-color); opacity: 0.85; }
.weather-fence-rain-time { height: 1.2em; white-space: nowrap; color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); font-variant-numeric: tabular-nums; }
.weather-fence[data-view="map"] .weather-map { height: 320px; border: 0; border-radius: 0; }
.weather-fence-map-pin { display: inline-flex; align-items: center; gap: 4px; }
.weather-fence.weather-fence-chip { container-type: normal; display: inline-flex; align-items: center; gap: 6px; max-width: 100%; margin: 0.25em 0; padding: 2px 10px 2px 6px; border-radius: 999px; white-space: nowrap; vertical-align: middle; }
.weather-fence-chip b { font-weight: 600; color: var(--title-color); font-variant-numeric: tabular-nums; }
.weather-fence-chip > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.weather-fence-chip-credit { flex: none; color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); }
@container (max-width: 440px) {
  .weather-fence-rain-value { display: none; }
  .weather-fence-facts { grid-template-columns: max-content; margin-left: 0; }
  .weather-fence-days { grid-template-columns: max-content max-content max-content minmax(24px, 1fr) max-content; }
  .weather-fence-day > span:nth-child(3) { display: none; }
}
`

export interface WeatherFenceContext {
  t: (key: string) => string
}

export type WeatherSpec = Extract<WeatherFence, { kind: 'weather' }>

/** The weather views shared by the code block and the sidebar panel. */
export function createWeatherViews(api: ValleyPluginApi, { t }: WeatherFenceContext) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const say = (key: string, value?: string) => t(key).replace('{value}', value ?? '')
  const problem = (error: unknown) => { const key = error instanceof Error ? error.message : ''; const text = t(key); return text === key ? t('serviceError') : text }

  function Icon({ shapes, size = 20, title }: { shapes: Shape[]; size?: number; title?: string }): Node {
    return h('svg', { className: 'weather-svg', viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', role: title ? 'img' : undefined, 'aria-label': title, 'aria-hidden': title ? undefined : true },
      ...shapes.map((shape, index) => h(shape.tag, {
        key: index, d: shape.d, cx: shape.cx, cy: shape.cy, r: shape.r, transform: shape.transform,
        className: shape.mask ? 'weather-mask' : shape.dot ? 'weather-dot' : undefined
      })))
  }
  const Glyph = ({ code, isDay, size }: { code: number; isDay: boolean; size?: number }) => {
    const wmo = weatherCode(code)
    return h(Icon, { shapes: glyphShapes(wmo.glyph, isDay), size, title: t(wmo.key) })
  }

  /** Re-renders when the language, this plugin's settings or the app's settings change. */
  function usePreferences() {
    const [, bump] = React.useReducer((value: number) => value + 1, 0)
    React.useEffect(() => {
      const offs = [api.ui.onLanguageChanged(bump), api.settings.subscribe(bump), api.settings.core.subscribe(bump)]
      return () => { for (const off of offs) off() }
    }, [])
    const format = api.settings.core.get('timeFormat') === '12h' ? '12h' as const : '24h' as const
    return { language: api.ui.language(), format, appUnits: api.settings.core.get('units'), home: savedPlace(api.settings.get().home) }
  }

  const forecasts = forecastStore(api)
  /**
   * The main place's full forecast for the footer chip and the Calendar box: shown at once when another view loaded it,
   * refreshed every ten minutes while the element's document is visible. `clearOnError` drops it when a load fails.
   */
  function useHomeForecast(home: Place | null, ref: { current: HTMLElement | null }, clearOnError = false): Forecast | null {
    const [forecast, setForecast] = React.useState<Forecast | null>(() => (home && forecasts.peek(home)) ?? null)
    React.useEffect(() => {
      if (!home) { setForecast(null); return }
      let alive = true
      setForecast(forecasts.peek(home) ?? null)
      const view = ref.current?.ownerDocument.defaultView ?? window
      const load = () => {
        if (view.document.visibilityState !== 'visible') return
        forecasts.load(home).then(value => { if (alive) setForecast(value) }, () => { if (alive && clearOnError) setForecast(null) })
      }
      load()
      const timer = view.setInterval(load, HOME_REFRESH_MS)
      view.document.addEventListener('visibilitychange', load)
      return () => { alive = false; view.clearInterval(timer); view.document.removeEventListener('visibilitychange', load) }
    }, [home ? `${home.latitude},${home.longitude}` : ''])
    return forecast
  }

  /** `forecast` is the part the block shows, cut from `source`, the place's full forecast. */
  type Loaded = { place: Place | null; forecast: Forecast; source: Forecast }
  type State = { data?: Loaded; error?: string }
  /** The point of a target that needs no lookup (a saved place or coordinates). */
  const pointOf = (target: WeatherTarget | null) => target?.kind === 'saved' ? target.place : target?.kind === 'point' ? target : null
  function useWeather(fence: WeatherSpec, home: Place | null, language: string, ref: { current: HTMLElement | null }) {
    const target: WeatherTarget | null = fence.target ?? (home ? { kind: 'saved', place: home } : null)
    const key = JSON.stringify([target, fence.days, fence.hours, target?.kind === 'place' ? language : ''])
    const loaded = (source: Forecast): Loaded => ({ place: target?.kind === 'saved' ? target.place : null, forecast: sliceForecast(source, fence.days, fence.hours), source })
    // A place another view already loaded is shown at once, without a loading state.
    const known = (): State => { const point = pointOf(target), source = point && forecasts.peek(point); return source ? { data: loaded(source) } : {} }
    const [state, setState] = React.useState(known)
    const shown = React.useRef(key)
    React.useEffect(() => {
      if (!target) return
      let alive = true
      const load = async (): Promise<Loaded> => {
        const point = pointOf(target)
        if (point) return loaded(await forecasts.load(point))
        if (target.kind !== 'place') throw new Error('fence.noPlace')
        const place = await geocodePlace(api, target.query, language)
        if (!place) throw new Error('fence.noPlace')
        return { ...loaded(await forecasts.load(place)), place }
      }
      const view = ref.current?.ownerDocument.defaultView ?? window
      const visible = () => Boolean(ref.current?.isConnected) && ref.current!.ownerDocument.visibilityState === 'visible'
      let retry = 0
      // A failed load is tried again after a minute; a shown block refreshes every 15 minutes.
      const run = () => {
        view.clearTimeout(retry)
        load().then(data => {
          if (alive) setState(previous => previous.data?.source === data.source && previous.data.place === data.place && !previous.error ? previous : { data })
        }, error => {
          if (!alive) return
          setState(previous => ({ ...previous, error: problem(error) }))
          retry = view.setTimeout(() => { if (alive && visible()) run() }, RETRY_MS)
        })
      }
      if (shown.current !== key) { shown.current = key; setState(known()) }
      run()
      const timer = view.setInterval(() => { if (visible()) run() }, REFRESH_MS)
      return () => { alive = false; view.clearInterval(timer); view.clearTimeout(retry) }
    }, [key])
    return { state, target }
  }

  function Now({ forecast, units, today, format }: { forecast: Forecast; units: UnitChoice; today?: DayWeather; format: '24h' | '12h' }): Node {
    const now = forecast.current
    const wmo = weatherCode(now.code)
    const fact = (label: string, value: Node | string, icon?: Shape[]) => h('div', { className: 'weather-fence-fact' },
      h('span', null, label), icon ? h(Icon, { shapes: icon, size: 14 }) : null, h('span', null, value))
    const windArrow = h('span', { style: { display: 'inline-flex', transform: `rotate(${now.windDirection}deg)` } }, h(Icon, { shapes: WIND_ARROW, size: 14 }))
    return h('div', { className: 'weather-fence-now' },
      h('div', { className: 'weather-fence-main' },
        h(Glyph, { code: now.code, isDay: now.isDay, size: 44 }),
        h('span', { className: 'weather-fence-temp' }, temperature(now.temperature, units.temperature)),
        h('div', { className: 'weather-fence-desc' },
          h('b', null, t(wmo.key)),
          h('span', { className: 'weather-fence-quiet' }, `${t('feelsLike')} ${temperature(now.apparent, units.temperature)}`),
          today ? h('span', { className: 'weather-fence-quiet' }, `${t('high')} ${temperature(today.max, units.temperature)} · ${t('low')} ${temperature(today.min, units.temperature)}`) : null)),
      h('div', { className: 'weather-fence-facts' },
        fact(t('wind'), h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } }, windArrow, `${wind(now.wind, units.wind)} ${t(compass(now.windDirection))}`)),
        fact(t('gusts'), wind(now.gusts, units.wind)),
        fact(t('humidity'), `${Math.round(now.humidity)} %`),
        fact(t('precipitation'), precipitation(now.precipitation, units.precipitation)),
        fact(t('pressure'), pressure(now.pressure, units.pressure)),
        Number.isNaN(now.uv) ? null : fact(t('page.uv'), uvIndex(now.uv, t)),
        today?.sunrise && today.sunset
          ? fact(t('sun'), h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            h(Icon, { shapes: SUNRISE, size: 14, title: t('sunrise') }), clockTime(today.sunrise, format),
            h(Icon, { shapes: SUNSET, size: 14, title: t('sunset') }), clockTime(today.sunset, format)))
          : null))
  }

  function Hours({ rows, units, format }: { rows: HourWeather[]; units: UnitChoice; format: '24h' | '12h' }): Node {
    if (!rows.length) return h('div', { className: 'weather-fence-empty' }, t('empty'))
    return h('div', { className: 'weather-fence-hours', role: 'list', 'aria-label': t('hourly') },
      rows.map((row, index) => h('div', { key: row.time, className: 'weather-fence-hour', role: 'listitem' },
        h('span', { className: 'weather-fence-quiet' }, index === 0 ? t('now') : hourLabel(row.time, format)),
        h(Glyph, { code: row.code, isDay: row.isDay, size: 22 }),
        h('b', null, temperature(row.temperature, units.temperature)),
        h('span', { className: 'weather-fence-pop' }, row.precipitationProbability ? `${row.precipitationProbability} %` : ''))))
  }

  function Days({ rows, units, language }: { rows: DayWeather[]; units: UnitChoice; language: string }): Node {
    if (!rows.length) return h('div', { className: 'weather-fence-empty' }, t('empty'))
    const low = Math.min(...rows.map(row => row.min)), high = Math.max(...rows.map(row => row.max))
    const span = Math.max(high - low, 1)
    return h('div', { className: 'weather-fence-days', role: 'list', 'aria-label': t('daily') },
      rows.map((row, index) => h('div', { key: row.date, className: 'weather-fence-day', role: 'listitem' },
        h('span', null, index === 0 ? t('today') : weekday(row.date, language)),
        h('span', null, h(Glyph, { code: row.code, isDay: true, size: 20 })),
        h('span', { className: 'weather-fence-quiet', title: precipitation(row.precipitation, units.precipitation) },
          row.precipitationProbability ? h(React.Fragment, null, h(Icon, { shapes: DROP, size: 12 }), ` ${row.precipitationProbability} %`) : ''),
        h('span', { className: 'weather-fence-min' }, temperature(row.min, units.temperature)),
        h('span', null, h('span', { className: 'weather-fence-bar' }, h('i', { style: { left: `${(row.min - low) / span * 100}%`, right: `${(high - row.max) / span * 100}%` } }))),
        h('span', null, temperature(row.max, units.temperature)))))
  }

  const empty = () => h('div', { className: 'weather-fence-empty' }, t('empty'))
  const stat = (shapes: Shape[] | Node, label: string, value: string) => h('div', { className: 'weather-fence-stat' },
    Array.isArray(shapes) ? h(Icon, { shapes, size: 18 }) : shapes,
    h('div', null, h('span', { className: 'weather-fence-quiet' }, label), h('b', null, value)))

  function Mini({ forecast, units }: { forecast: Forecast; units: UnitChoice }): Node {
    const now = forecast.current, today = forecast.daily[0]
    return h('div', { className: 'weather-fence-mini' },
      h(Glyph, { code: now.code, isDay: now.isDay, size: 32 }),
      h('span', { className: 'weather-fence-temp' }, temperature(now.temperature, units.temperature)),
      h('div', { className: 'weather-fence-desc' },
        h('b', null, t(weatherCode(now.code).key)),
        today ? h('span', { className: 'weather-fence-quiet' }, `${t('high')} ${temperature(today.max, units.temperature)} · ${t('low')} ${temperature(today.min, units.temperature)}`) : null))
  }

  function Week({ rows, units, language }: { rows: DayWeather[]; units: UnitChoice; language: string }): Node {
    if (!rows.length) return empty()
    return h('div', { className: 'weather-fence-hours weather-fence-week', role: 'list', 'aria-label': t('daily') },
      rows.map((row, index) => h('div', { key: row.date, className: 'weather-fence-hour', role: 'listitem' },
        h('span', { className: 'weather-fence-quiet' }, index === 0 ? t('today') : weekday(row.date, language)),
        h(Glyph, { code: row.code, isDay: true, size: 20 }),
        h('b', null, temperature(row.max, units.temperature)),
        h('span', { className: 'weather-fence-pop' }, temperature(row.min, units.temperature)))))
  }

  /** The chance of precipitation per hour as bars; an hour Open-Meteo gave no chance for has no bar. */
  function Rain({ rows, units, format }: { rows: HourWeather[]; units: UnitChoice; format: '24h' | '12h' }): Node {
    if (!rows.length) return empty()
    const chance = (row: HourWeather) => row.precipitationProbability !== null && Number.isFinite(row.precipitationProbability) ? row.precipitationProbability : null
    const known = rows.map(chance).filter((value): value is number => value !== null)
    const amounts = rows.map(row => row.precipitation).filter((value): value is number => value !== null && Number.isFinite(value))
    const summary = [known.length ? `${t('details.rainChance')} ${Math.max(...known)} %` : '', amounts.length ? precipitation(amounts.reduce((sum, value) => sum + value, 0), units.precipitation) : ''].filter(Boolean).join(' · ')
    const step = Math.ceil(rows.length / 6)
    return h('div', { className: 'weather-fence-rain' },
      summary ? h('div', { className: 'weather-fence-rain-sum' }, h(Icon, { shapes: UMBRELLA, size: 14 }), h('span', null, summary)) : null,
      h('div', { className: 'weather-fence-rain-bars', role: 'list', 'aria-label': t('hourly') },
        rows.map((row, index) => {
          const value = chance(row)
          return h('div', { key: row.time, className: 'weather-fence-rain-col', role: 'listitem', title: `${hourLabel(row.time, format)}${value === null ? '' : ` · ${value} %`}` },
            h('span', { className: 'weather-fence-rain-value' }, value === null ? '' : `${value} %`),
            h('span', { className: 'weather-fence-rain-bar' }, value === null || value === 0 ? null : h('i', { style: { height: `${value}%` } })),
            h('span', { className: 'weather-fence-rain-time' }, index % step ? '' : index === 0 ? t('now') : hourLabel(row.time, format)))
        })))
  }

  function Sun({ today, format }: { today?: DayWeather; format: '24h' | '12h' }): Node {
    if (!today?.sunrise || !today.sunset) return empty()
    // Polar night or midnight sun: Open-Meteo answers the same time for both (30 Nov).
    if (today.sunrise === today.sunset) return h('div', { className: 'weather-fence-empty' }, t('fence.noSunEvents'))
    const span = daylight(today.sunrise, today.sunset)
    return h('div', { className: 'weather-fence-strip' },
      stat(SUNRISE, t('sunrise'), clockTime(today.sunrise, format)),
      stat(SUNSET, t('sunset'), clockTime(today.sunset, format)),
      span ? stat(SUN, t('details.daylight'), span) : null)
  }

  function Wind({ forecast, units }: { forecast: Forecast; units: UnitChoice }): Node {
    const now = forecast.current
    if (Number.isNaN(now.wind)) return empty()
    const arrow = h('span', { style: { display: 'inline-flex', transform: `rotate(${now.windDirection}deg)` } }, h(Icon, { shapes: WIND_ARROW, size: 18 }))
    return h('div', { className: 'weather-fence-strip' },
      stat(arrow, t('wind'), Number.isNaN(now.windDirection) ? wind(now.wind, units.wind) : `${wind(now.wind, units.wind)} ${t(compass(now.windDirection))}`),
      Number.isNaN(now.gusts) ? null : stat(WIND, t('gusts'), wind(now.gusts, units.wind)))
  }

  function Uv({ forecast }: { forecast: Forecast }): Node {
    const now = forecast.current.uv, max = forecast.daily[0]?.uvMax
    const hasMax = typeof max === 'number' && Number.isFinite(max)
    if (Number.isNaN(now) && !hasMax) return empty()
    return h('div', { className: 'weather-fence-strip' },
      Number.isNaN(now) ? null : stat(SUN, t('page.uv'), uvIndex(now, t)),
      hasMax ? stat(SUN, t('page.uvMax'), uvIndex(max, t)) : null)
  }

  let map: ReturnType<typeof createWeatherMap> | null = null
  /** The weather map of the page for the block's one place, with its layer and time bar; the plain wheel scrolls the note. */
  function FenceMap({ place, forecast, layer, units, language, format }: { place: Place; forecast: Forecast; layer: WeatherSpec['layer']; units: UnitChoice; language: string; format: '24h' | '12h' }): Node {
    map ??= createWeatherMap(api, { plus: h(Icon, { shapes: PLUS, size: 14 }), minus: h(Icon, { shapes: MINUS, size: 14 }), play: h(Icon, { shapes: PLAY, size: 16 }), pause: h(Icon, { shapes: PAUSE, size: 16 }), pin: h(Icon, { shapes: PIN, size: 16 }), target: h(Icon, { shapes: TARGET, size: 16 }) }, t)
    const now = forecast.current
    const places = React.useMemo(() => [place], [place.latitude, place.longitude, place.name])
    return h(map.WeatherMap, {
      places, selected: place, onSelect: () => {}, layer: layer ?? null, units, language, format,
      renderPin: (shown: Place) => h('span', { className: 'weather-fence-map-pin' }, h(Glyph, { code: now.code, isDay: now.isDay, size: 18 }), h('b', null, temperature(now.temperature, units.temperature)), h('span', null, shown.name))
    })
  }

  function Weather({ fence }: { fence: WeatherSpec }): Node {
    const ref = React.useRef<HTMLElement>(null)
    const preferences = usePreferences()
    const { state, target } = useWeather(fence, preferences.home, preferences.language, ref)
    const units = unitChoice(fence.system, preferences.appUnits)
    const data = state.data
    const place = data?.place
    const typed = target?.kind === 'place' ? target.query : target?.kind === 'saved' ? target.place.name : ''
    const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    // The place as written stays the title ("Zürich", not the geocoder's "Zurich"); the match's region and country follow it.
    const details = place ? [fold(place.name) === fold(typed) ? '' : place.name, place.region && fold(place.region) !== fold(place.name) ? place.region : '', place.country].filter(Boolean).join(', ') : ''
    const point = target?.kind === 'point' ? `${target.latitude.toFixed(2)}, ${target.longitude.toFixed(2)}` : ''
    const title = fence.name || typed || point
    const subtitle = fence.name ? [typed, details].filter(Boolean).join(', ') || point : details
    const mapPlace: Place | null = target?.kind === 'saved' ? target.place : target?.kind === 'point' ? { name: fence.name || point, region: '', country: '', latitude: target.latitude, longitude: target.longitude } : place ? { ...place, name: typed || place.name } : null
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const asOf = data ? `${t('asOf')} ${clockTime(data.forecast.current.time, preferences.format)}${data.forecast.timezone && data.forecast.timezone !== localZone ? ` ${data.forecast.timezone.split('/').pop()!.replace(/_/g, ' ')}` : ''}` : ''
    const body = (): Node | Node[] => {
      if (!target) return h('div', { className: 'weather-fence-empty' }, t('fence.needLocation'))
      if (state.error && !data) return h('div', { className: 'weather-fence-empty' }, state.error.replace('{value}', typed || point))
      if (!data) return h('div', { className: 'weather-fence-empty' }, t('fence.loading'))
      const { forecast } = data
      switch (fence.view) {
        case 'mini': return h(Mini, { forecast, units })
        case 'week': return h(Week, { rows: forecast.daily, units, language: preferences.language })
        case 'rain': return h(Rain, { rows: forecast.hourly, units, format: preferences.format })
        case 'sun': return h(Sun, { today: forecast.daily[0], format: preferences.format })
        case 'wind': return h(Wind, { forecast, units })
        case 'uv': return h(Uv, { forecast })
        case 'map': return h(FenceMap, { place: mapPlace!, forecast, layer: fence.layer, units, language: preferences.language, format: preferences.format })
        case 'current': return h(Now, { forecast, units, today: forecast.daily[0], format: preferences.format })
        case 'hourly': return h(Hours, { rows: forecast.hourly, units, format: preferences.format })
        case 'daily': return h(Days, { rows: forecast.daily, units, language: preferences.language })
        default: return [
          h(Now, { key: 'now', forecast, units, today: forecast.daily[0], format: preferences.format }),
          h(Hours, { key: 'hours', rows: forecast.hourly, units, format: preferences.format }),
          h(Days, { key: 'days', rows: forecast.daily, units, language: preferences.language })
        ]
      }
    }
    const credit = (props: Record<string, unknown>, text: string) => h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noreferrer', ...props }, text)
    if (fence.view === 'chip') {
      // One line in the text: sky, temperature, conditions and the place; the credit is the link at its end.
      const now = data?.forecast.current
      const waiting = !target ? t('fence.needLocation') : state.error && !data ? state.error.replace('{value}', typed || point) : t('fence.loading')
      return h('span', { ref, className: 'weather-fence weather-fence-chip', 'data-view': 'chip', title: now ? [title || t('manifest.name'), subtitle, asOf].filter(Boolean).join(' · ') : undefined },
        now ? h(Glyph, { code: now.code, isDay: now.isDay, size: 16 }) : null,
        now ? h('b', null, temperature(now.temperature, units.temperature)) : null,
        now ? h('span', null, t(weatherCode(now.code).key)) : null,
        h('span', { className: 'weather-fence-quiet' }, now ? title || t('manifest.name') : waiting),
        credit({ className: 'weather-fence-chip-credit', title: t('attribution'), 'aria-label': t('attribution') }, 'Open-Meteo'))
    }
    return h('div', { ref, className: SMALL_VIEWS.has(fence.view) ? 'weather-fence weather-fence-small' : 'weather-fence', 'data-view': fence.view },
      h('div', { className: 'weather-fence-head' },
        h('span', { className: 'weather-fence-title' }, title || t('manifest.name')),
        subtitle ? h('span', { className: 'weather-fence-place' }, subtitle) : null,
        h('span', { className: 'weather-fence-sub', title: units.temperature !== 'c' ? temperatureSymbol(units.temperature) : undefined }, asOf)),
      body(),
      // The map credits Open-Meteo itself while it shows a layer.
      fence.view === 'map' && fence.layer && data ? null : h('div', { className: 'weather-fence-foot' },
        credit({}, t('attribution'))))
  }

  function View({ code }: { code: string }): Node {
    const fence = React.useMemo(() => parseWeatherFence(code), [code])
    if (fence.kind === 'error') return h('div', { className: 'weather-fence' }, h('div', { className: 'weather-fence-empty' }, say(fence.key, fence.value)))
    return h(Weather, { fence })
  }

  return { Days, Glyph, Hours, Icon, Mini, Rain, Sun, Uv, View, Weather, Week, Wind, useHomeForecast, usePreferences, useWeather }
}

export function registerWeatherFence(api: ValleyPluginApi, context: WeatherFenceContext): () => void {
  const { View } = createWeatherViews(api, context)
  return api.markdown.registerCodeBlockRenderer('weather', (code, el) => {
    el.classList.add('weather-fence-host')
    return api.ui.renderReact(el, api.React.createElement(View, { code }))
  }, { examples: codeBlockExamples.weather })
}
