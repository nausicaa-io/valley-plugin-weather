/**
 * `weather.page` (main workspace): one place in full, without cards (25 Nov). The first bar names the
 * place (the sidebars list and switch them). Below: the current
 * conditions beside every fact Open-Meteo gives, the hours as a strip and a chart, the map with the
 * Open-Meteo weather layer (temperature, precipitation, wind or clouds, now and the next 24 hours
 * with a time slider and Play) and every place's pin, then
 * 16 days as a chart and a list. A tab's `instanceId` is `place:<latitude>,<longitude>`; without one
 * it shows the home place.
 */
import { provideBookmarkSurface, type InteropValueSchema, type MainWorkspaceViewProps, type UiVisual, type ValleyPluginApi } from '@valley/plugin-sdk'
import { createCharts } from './charts'
import { forecastStore } from './forecasts'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { glyphIconSrc, MINUS, PAUSE, PIN, PLAY, PLUS, SUNRISE, SUNSET, TARGET, WIND_ARROW } from './icons'
import { MAP_LAYERS, type MapLayer } from './layer'
import { createWeatherMap } from './map'
import { publishPageDetails } from './details'
import { allPlaces, readHome } from './places'
import { clockTime, compass, placeDetails, precipitation, pressure, samePlace, temperature, unitChoice, uvIndex, weatherCode, wind, lastSky, skyKey, type Forecast, type Place } from './weather'

export const PAGE_CSS = `
.weather-page { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--background-color, transparent); }
.weather-page-bar { display: flex; align-items: center; gap: 8px; flex: none; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 calc(var(--plugin-actions-offset, 36px) + 6px) 0 calc(var(--plugin-navigation-offset, 60px) + 6px); border-bottom: 1px solid var(--border-light); }
.weather-page-bar h1 { flex: 1; min-width: 0; margin: 0; color: var(--title-color); font-size: var(--normal-font-size, 1rem); font-weight: 600; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-page-bar-side { display: flex; align-items: center; justify-content: flex-end; width: 28px; flex: none; }
.weather-page-body { flex: 1; min-height: 0; overflow-y: auto; container-type: inline-size; }
.weather-page-inner { max-width: 1100px; margin: 0 auto; padding: 8px 24px 32px; box-sizing: border-box; }
.weather-section { padding: 20px 0; border-top: 1px solid var(--border-light); }
.weather-section:first-child { border-top: 0; }
.weather-section-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.weather-section-head h2 { margin: 0; color: var(--title-color); font-size: var(--normal-font-size, 1rem); font-weight: 600; }
.weather-section-head > :last-child:not(h2) { margin-left: auto; }
.weather-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); align-items: center; gap: 20px 40px; }
.weather-hero-now { display: grid; gap: 6px; min-width: 0; }
.weather-hero-main { display: flex; align-items: center; gap: 12px; color: var(--title-color); --weather-mask-bg: var(--background-color, var(--container-color)); }
.weather-hero-temp { font-size: 2.6rem; line-height: 1; font-weight: 300; font-variant-numeric: tabular-nums; }
.weather-hero-desc { display: grid; gap: 3px; min-width: 0; }
.weather-hero-desc b { font-size: 1.05rem; font-weight: 600; color: var(--title-color); }
.weather-hero-desc span { color: var(--text-secondary); }
.weather-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 20px; }
.weather-fact { display: grid; gap: 3px; min-width: 0; }
.weather-fact > span { color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); }
.weather-fact > b { display: flex; align-items: center; gap: 5px; color: var(--title-color); font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.weather-seg { display: flex; gap: 2px; padding: 2px; border-radius: var(--shell-control-radius, 6px); background: var(--hover-bg); }
.weather-seg button { height: calc(var(--search-field-height, 26px) - 4px); padding: 0 10px; border: 0; border-radius: calc(var(--shell-control-radius, 6px) - 2px); background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--small-font-size); white-space: nowrap; cursor: pointer; }
.weather-seg button:hover { color: var(--text-color); }
.weather-seg button.active { background: var(--background-color, var(--container-color)); color: var(--title-color); box-shadow: 0 0 0 1px var(--border-light); }
.weather-page .weather-fence { margin: 0; border: 0; border-radius: 0; background: transparent; --weather-mask-bg: var(--background-color, var(--container-color)); }
.weather-page .weather-fence-hours { border-bottom: 0; margin-bottom: 12px; scrollbar-width: thin; }
.weather-page .weather-fence-hour { flex: 1 0 56px; }
.weather-page .weather-fence-days { column-gap: 0; }
.weather-page .weather-fence-day > span { padding: 9px 14px 9px 0; }
.weather-page .weather-fence-day > span:first-child { padding-left: 0; }
.weather-page .weather-fence-day > span:last-child { padding-right: 0; }
.weather-page .weather-fence-day:first-child > span { border-top: 1px solid var(--border-light); }
.weather-page-foot { padding-top: 16px; border-top: 1px solid var(--border-light); color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); }
.weather-page-foot a { color: inherit; }
.weather-page-empty { display: grid; place-items: center; gap: 12px; padding: 60px 20px; color: var(--text-secondary); text-align: center; }
@container (max-width: 720px) {
  .weather-hero { grid-template-columns: minmax(0, 1fr); }
  .weather-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .weather-section-head { flex-wrap: wrap; }
}
/* Phone widths (25 Nov): tighter margins, the layer switch spans the row, a shorter map, wrapping chart legends and a two-line tooltip slot. */
@container (max-width: 520px) {
  .weather-page-inner { padding: 4px 12px 24px; }
  .weather-section { padding: 16px 0; }
  .weather-hero-temp { font-size: 2.3rem; }
  .weather-facts { gap: 12px 14px; }
  .weather-section-head .weather-seg { flex: 1 1 100%; margin-left: 0; }
  .weather-seg button { flex: 1 1 0; min-width: 0; padding: 0 4px; overflow: hidden; text-overflow: ellipsis; }
  .weather-page .weather-map { height: 300px; }
  .weather-page .weather-map-legend { min-width: 110px; bottom: 26px; }
  .weather-page .weather-map-credit { left: 4px; max-width: calc(100% - 8px); box-sizing: border-box; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: right; }
  .weather-page .weather-map-at { min-width: 5.5em; }
  .weather-chart-key { flex-wrap: wrap; gap: 4px 12px; }
  .weather-chart-tipline { height: 40px; }
  .weather-chart-tipline .weather-chart-tip { flex-wrap: wrap; row-gap: 0; max-width: 100%; box-sizing: border-box; white-space: normal; }
  .weather-page .weather-fence-hour { flex: 1 0 48px; }
  .weather-page .weather-fence-day > span { padding-right: 10px; }
}
@container (max-width: 380px) {
  .weather-hero-main { gap: 8px; }
  .weather-hero-temp { font-size: 2rem; }
  .weather-fact > b { font-size: var(--small-font-size); }
  .weather-page .weather-map { height: 260px; }
}
`

const PLACE_INSTANCE = 'place:'
export const placeInstance = (place: Place) => `${PLACE_INSTANCE}${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`
export function instancePoint(instanceId: string | undefined): { latitude: number; longitude: number } | null {
  const match = instanceId?.startsWith(PLACE_INSTANCE) ? /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(instanceId.slice(PLACE_INSTANCE.length)) : null
  return match ? { latitude: Number(match[1]), longitude: Number(match[2]) } : null
}

/** Opens the Weather page on a place (home when null); ⌘-click opens a new tab. */
export function openWeatherPage(api: ValleyPluginApi, place: Place | null, newTab: boolean): void {
  if (place) {
    const sky = lastSky.get(skyKey(place))
    setTab(placeInstance(place), { title: place.name, ...(sky ? { visual: skyIcon(sky) } : tabs.get(placeInstance(place))?.visual ? { visual: tabs.get(placeInstance(place))!.visual } : {}) })
  }
  api.workspace.openMainTab({ ...(place ? { instanceId: placeInstance(place), title: place.name } : {}), newTab })
}

/**
 * What each page tab shows: the place's name and the current sky as its icon. An entry outlives its view,
 * because the host unmounts hidden tabs and their icon must stay the sky (26 Nov); a tab that was never
 * shown (restored at start) gets its sky from a forecast asked in the background, renewed after `TAB_SKY_MS`.
 */
const tabs = new Map<string, { title: string; visual?: UiVisual }>()
const tabTimes = new Map<string, number>()
const tabListeners = new Set<() => void>()
const TAB_SKY_MS = 30 * 60_000
function setTab(instanceId: string | undefined, value: { title: string; visual?: UiVisual }): void {
  const id = instanceId ?? '', old = tabs.get(id)
  if (value.visual) tabTimes.set(id, Date.now())
  if (old?.title === value.title && JSON.stringify(old.visual) === JSON.stringify(value.visual)) return
  tabs.set(id, value)
  for (const listener of [...tabListeners]) listener()
}
const skyIcon = (sky: { code: number; isDay: boolean }): UiVisual => ({ kind: 'icon', src: glyphIconSrc(weatherCode(sky.code).glyph, sky.isDay) }) as UiVisual
const skyVisual = (forecast: Forecast): UiVisual => skyIcon(forecast.current)

export function registerWeatherPage(api: ValleyPluginApi, context: WeatherFenceContext): () => void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Days, Glyph, Hours, Icon, usePreferences, useWeather } = createWeatherViews(api, context)
  const { HourChart, DayChart } = createCharts(api, t)
  const { WeatherMap } = createWeatherMap(api, { plus: h(Icon, { shapes: PLUS, size: 14 }), minus: h(Icon, { shapes: MINUS, size: 14 }), play: h(Icon, { shapes: PLAY, size: 16 }), pause: h(Icon, { shapes: PAUSE, size: 16 }), pin: h(Icon, { shapes: PIN, size: 16 }), target: h(Icon, { shapes: TARGET, size: 16 }) }, t)
  const NO_PLACE: WeatherSpec = { kind: 'weather', target: null, name: '', view: 'forecast', days: 7, hours: 24, system: null }
  const spec = (place: Place, days = 7, hours = 24): WeatherSpec => ({ kind: 'weather', target: { kind: 'saved', place }, name: '', view: 'forecast', days, hours, system: null })
  // The map layer chosen last, kept while the app runs.
  const layerChoice = api.runtime.getOrCreate('weather.layer', () => ({ value: 'temperature' as MapLayer }))

  /** A place's map pin: the sky, the temperature and the name, loaded like a panel row; a pan does not render it again. */
  const Pin = React.memo(function Pin({ place }: { place: Place }): Node {
    const ref = React.useRef<HTMLSpanElement>(null)
    const preferences = usePreferences()
    const fence = React.useMemo(() => spec(place), [place.latitude, place.longitude, place.name])
    const { state } = useWeather(fence, null, preferences.language, ref)
    const units = unitChoice(null, preferences.appUnits)
    const now = state.data?.forecast.current
    return h('span', { ref, style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
      now ? h(Glyph, { code: now.code, isDay: now.isDay, size: 18 }) : null,
      now ? h('b', null, temperature(now.temperature, units.temperature)) : null,
      h('span', null, place.name))
  })

  function Page({ instanceId }: MainWorkspaceViewProps): Node {
    const preferences = usePreferences()
    const home = readHome(api)
    const places = allPlaces(api)
    const point = instancePoint(instanceId)
    const fromInstance = point ? places.find(place => samePlace(place, { name: '', region: '', country: '', ...point })) ?? null : null
    const [chosen, setChosen] = React.useState<Place | null>(null)
    const selected = chosen && places.some(place => samePlace(place, chosen)) ? chosen : fromInstance ?? home ?? places[0] ?? null
    const ref = React.useRef<HTMLDivElement>(null)
    const fence = React.useMemo(() => selected ? spec(selected, 16, 48) : null, [selected?.latitude, selected?.longitude, selected?.name])
    const { state } = useWeather(fence ?? NO_PLACE, null, preferences.language, ref)
    const units = unitChoice(null, preferences.appUnits)
    const [layer, setLayer] = React.useState<MapLayer>(layerChoice.value)
    const sky = state.data?.forecast.current
    const glyph = sky ? weatherCode(sky.code).glyph : null
    React.useEffect(() => { api.workspace.setMainTabTitle(selected ? selected.name : t('manifest.name'), instanceId) }, [selected?.name, instanceId])
    React.useEffect(() => {
      const title = selected ? selected.name : t('manifest.name')
      setTab(instanceId, { title, ...(state.data ? { visual: skyVisual(state.data.forecast) } : tabs.get(instanceId ?? '')?.title === title ? { visual: tabs.get(instanceId ?? '')!.visual } : {}) })
    }, [selected?.name, instanceId, glyph, sky?.isDay])
    // The footer details and Properties Info read this page's place, forecast and map layer.
    const loaded = state.data?.forecast ?? null
    React.useEffect(() => { publishPageDetails(instanceId, selected ? { place: selected, forecast: loaded, layer } : null) }, [instanceId, selected?.latitude, selected?.longitude, selected?.name, loaded, layer])
    React.useEffect(() => () => publishPageDetails(instanceId, null), [instanceId])

    const bar = h('div', { className: 'weather-page-bar' },
      h('span', { className: 'weather-page-bar-side', 'aria-hidden': true }),
      h('h1', { title: selected ? placeDetails(selected) || selected.name : undefined }, selected ? selected.name : t('manifest.name')),
      h('span', { className: 'weather-page-bar-side', 'aria-hidden': true }))

    if (!selected) return h('div', { className: 'weather-page' }, bar, h('div', { className: 'weather-page-empty' }, h('span', null, t('page.empty'))))
    const forecast = state.data?.forecast
    const today = forecast?.daily[0]
    const fact = (label: string, value: Node | string) => h('div', { className: 'weather-fact' }, h('span', null, label), h('b', null, value))
    const hero = forecast ? h('section', { className: 'weather-section weather-hero' },
      h('div', { className: 'weather-hero-now' },
        h('div', { className: 'weather-hero-main' },
          h(Glyph, { code: forecast.current.code, isDay: forecast.current.isDay, size: 44 }),
          h('span', { className: 'weather-hero-temp' }, temperature(forecast.current.temperature, units.temperature)),
          h('div', { className: 'weather-hero-desc' },
            h('b', null, t(weatherCode(forecast.current.code).key)),
            h('span', null, `${t('feelsLike')} ${temperature(forecast.current.apparent, units.temperature)}`),
            today ? h('span', null, `${t('high')} ${temperature(today.max, units.temperature)} · ${t('low')} ${temperature(today.min, units.temperature)}`) : null))),
      h('div', { className: 'weather-facts' },
        fact(t('wind'), h(React.Fragment, null,
          h('span', { style: { display: 'inline-flex', transform: `rotate(${forecast.current.windDirection}deg)` } }, h(Icon, { shapes: WIND_ARROW, size: 14 })),
          `${wind(forecast.current.wind, units.wind)} ${t(compass(forecast.current.windDirection))}`)),
        fact(t('gusts'), wind(forecast.current.gusts, units.wind)),
        fact(t('humidity'), `${Math.round(forecast.current.humidity)} %`),
        fact(t('precipitation'), precipitation(forecast.current.precipitation, units.precipitation)),
        fact(t('pressure'), pressure(forecast.current.pressure, units.pressure)),
        today && today.precipitationProbability !== null ? fact(t('page.rainChance'), `${today.precipitationProbability} %`) : null,
        Number.isNaN(forecast.current.uv) ? null : fact(t('page.uv'), uvIndex(forecast.current.uv, t)),
        today?.uvMax !== null && today?.uvMax !== undefined ? fact(t('page.uvMax'), uvIndex(today.uvMax, t)) : null,
        today?.sunrise ? fact(t('sunrise'), h(React.Fragment, null, h(Icon, { shapes: SUNRISE, size: 14 }), clockTime(today.sunrise, preferences.format))) : null,
        today?.sunset ? fact(t('sunset'), h(React.Fragment, null, h(Icon, { shapes: SUNSET, size: 14 }), clockTime(today.sunset, preferences.format))) : null))
      : h('section', { className: 'weather-section' }, h('div', { className: 'weather-page-empty' }, state.error ?? t('fence.loading')))
    const chooseLayer = (next: MapLayer) => { layerChoice.value = next; setLayer(next) }
    return h('div', { className: 'weather-page' }, bar,
      h('div', { className: 'weather-page-body' },
        h('div', { ref, className: 'weather-page-inner' },
          hero,
          forecast ? h('section', { className: 'weather-section' },
            h('div', { className: 'weather-section-head' }, h('h2', null, t('page.nextHours'))),
            h('div', { className: 'weather-fence' }, h(Hours, { rows: forecast.hourly, units, format: preferences.format })),
            h(HourChart, { rows: forecast.hourly, units, format: preferences.format, language: preferences.language })) : null,
          h('section', { className: 'weather-section' },
            h('div', { className: 'weather-section-head' },
              h('h2', null, t('page.weatherMap')),
              h('div', { className: 'weather-seg', role: 'radiogroup', 'aria-label': t('page.weatherMap') },
                MAP_LAYERS.map(option => h('button', {
                  key: option, type: 'button', role: 'radio', 'aria-checked': layer === option, className: layer === option ? 'active' : undefined,
                  onClick: () => chooseLayer(option)
                }, t(`page.layer.${option}`))))),
            h(WeatherMap, { places, selected, onSelect: setChosen, renderPin: (place: Place) => h(Pin, { place }), layer, units, language: preferences.language, format: preferences.format })),
          forecast ? h('section', { className: 'weather-section' },
            h('div', { className: 'weather-section-head' }, h('h2', null, t('page.nextDays'))),
            h(DayChart, { rows: forecast.daily, units, language: preferences.language }),
            h('div', { className: 'weather-fence' }, h(Days, { rows: forecast.daily, units, language: preferences.language }))) : null,
          h('div', { className: 'weather-page-foot' },
            h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noreferrer' }, t('attribution')), ' · © OpenStreetMap contributors'))))
  }

  api.registerView('weather.page', Page)
  // The sky of a tab without a fresh one, asked once at a time per tab; every view shares the same forecast.
  const forecasts = forecastStore(api)
  const asking = new Set<string>()
  const askSky = (instanceId: string | undefined) => {
    const id = instanceId ?? '', point = instancePoint(instanceId)
    if (!point || asking.has(id) || Date.now() - (tabTimes.get(id) ?? 0) < TAB_SKY_MS) return
    asking.add(id)
    const place = allPlaces(api).find(other => samePlace(other, { name: '', region: '', country: '', ...point }))
    forecasts.load(point)
      .then(forecast => setTab(instanceId, { title: tabs.get(id)?.title ?? place?.name ?? t('manifest.name'), visual: skyVisual(forecast) }), () => {})
      .finally(() => asking.delete(id))
  }
  // A Weather tab is bookmarked (and copied as a link) by its place; the host reopens it on the same `place:` instance.
  const placeState = (point: { latitude: number; longitude: number } | null) => point ? { v: 1, latitude: point.latitude, longitude: point.longitude } : {}
  return provideBookmarkSurface(api, {
    id: 'weather.main_workspace',
    surface: 'main_workspace',
    getSnapshot: (instanceId?: string) => {
      const tab = tabs.get(instanceId ?? '')
      askSky(instanceId)
      // Before its page has loaded, a tab already carries its place's name and the last sky seen there.
      const point = instancePoint(instanceId) ?? readHome(api)
      const place = point ? allPlaces(api).find(other => samePlace(other, { name: '', region: '', country: '', ...point })) : null
      const sky = point ? lastSky.get(skyKey(point)) : undefined
      const visual = tab?.visual ?? (sky ? skyIcon(sky) : undefined)
      return { title: tab?.title ?? place?.name ?? t('manifest.name'), ...(visual ? { visual } : {}), view: placeState(instancePoint(instanceId)) }
    },
    subscribe: (listener: () => void) => { tabListeners.add(listener); return () => { tabListeners.delete(listener) } },
    restore: (state, instanceId) => {
      const point = instancePoint(instanceId)
      if (!point || state.latitude !== point.latitude || state.longitude !== point.longitude) throw new Error('Unsupported Weather bookmark.')
    }
  }, {
    stateSchema: BOOKMARK_STATE,
    description: snapshot => {
      const point = { latitude: Number(snapshot.view.latitude), longitude: Number(snapshot.view.longitude) }
      const place = allPlaces(api).find(other => samePlace(other, { name: '', region: '', country: '', ...point }))
      return place?.region || `${point.latitude.toFixed(2)}, ${point.longitude.toFixed(2)}`
    },
    validate: (state, request) => {
      const point = instancePoint(request.instanceId)
      return !!point && state.latitude === point.latitude && state.longitude === point.longitude
    }
  })
}

const BOOKMARK_STATE: InteropValueSchema = {
  type: 'object',
  properties: { v: { type: 'literal', value: 1 }, latitude: { type: 'number' }, longitude: { type: 'number' } },
  required: ['v', 'latitude', 'longitude'],
  additionalProperties: false
}
