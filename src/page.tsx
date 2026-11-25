/**
 * `weather.page` (main workspace): one place in full. A row of place chips on top (home first,
 * then the saved places, and Add a place), a map of every place with its weather, the current
 * conditions, a chart of the next 48 hours, a chart of 16 days and the day list. A tab's
 * `instanceId` is `place:<latitude>,<longitude>`; without one it shows the home place.
 */
import type { MainWorkspaceViewProps, ValleyPluginApi } from '@valley/plugin-sdk'
import { createCharts } from './charts'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { HOME, MINUS, PLUS } from './icons'
import { createWeatherMap } from './map'
import { addPlace, allPlaces, pickPlace, readHome, setHome } from './places'
import { placeDetails, samePlace, temperature, unitChoice, type Place } from './weather'

export const PAGE_CSS = `
.weather-page { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--background-color, transparent); }
.weather-page-bar { display: flex; align-items: center; gap: 6px; flex: none; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 10px; border-bottom: 1px solid var(--border-light); overflow-x: auto; scrollbar-width: none; }
.weather-chip { display: inline-flex; align-items: center; gap: 5px; flex: none; height: 26px; padding: 0 10px; border: 0; border-radius: 999px; background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--small-font-size); cursor: pointer; white-space: nowrap; }
.weather-chip:hover { background: var(--hover-bg); color: var(--text-color); }
.weather-chip.selected { background: var(--hover-bg); color: var(--title-color); font-weight: 600; }
.weather-chip:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
.weather-page-body { flex: 1; min-height: 0; overflow-y: auto; }
.weather-page-inner { max-width: 1100px; margin: 0 auto; padding: 16px 20px 32px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.weather-page-title { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.weather-page-title h1 { margin: 0; font-size: 1.6rem; font-weight: 600; color: var(--title-color); }
.weather-page-title span { color: var(--text-secondary); }
.weather-page-title button { margin-left: auto; }
.weather-page .weather-fence { margin: 0; }
.weather-page .weather-fence-head, .weather-page .weather-fence-foot { display: none; }
.weather-page-foot { color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); }
.weather-page-foot a { color: inherit; }
.weather-page-empty { display: grid; place-items: center; gap: 12px; padding: 60px 20px; color: var(--text-secondary); text-align: center; }
.weather-text-btn { height: 26px; padding: 0 10px; border: 1px solid var(--border-light); border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-color); font: inherit; font-size: var(--small-font-size); cursor: pointer; }
.weather-text-btn:hover:not(:disabled) { background: var(--hover-bg); }
.weather-text-btn:disabled { opacity: 0.5; cursor: default; }
`

const PLACE_INSTANCE = 'place:'
export const placeInstance = (place: Place) => `${PLACE_INSTANCE}${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`
export function instancePoint(instanceId: string | undefined): { latitude: number; longitude: number } | null {
  const match = instanceId?.startsWith(PLACE_INSTANCE) ? /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(instanceId.slice(PLACE_INSTANCE.length)) : null
  return match ? { latitude: Number(match[1]), longitude: Number(match[2]) } : null
}

/** Opens the Weather page on a place (home when null); ⌘-click opens a new tab. */
export function openWeatherPage(api: ValleyPluginApi, place: Place | null, newTab: boolean): void {
  api.workspace.openMainTab({ ...(place ? { instanceId: placeInstance(place) } : {}), newTab })
}

export function registerWeatherPage(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Days, Glyph, Icon, Now, usePreferences, useWeather } = createWeatherViews(api, context)
  const { HourChart, DayChart } = createCharts(api, t)
  const { WeatherMap } = createWeatherMap(api, { plus: h(Icon, { shapes: PLUS, size: 14 }), minus: h(Icon, { shapes: MINUS, size: 14 }) }, t)
  const NO_PLACE: WeatherSpec = { kind: 'weather', target: null, name: '', view: 'forecast', days: 7, hours: 24, system: null }
  const spec = (place: Place, days = 7, hours = 24): WeatherSpec => ({ kind: 'weather', target: { kind: 'saved', place }, name: '', view: 'forecast', days, hours, system: null })

  /** A pin's content: the sky, the temperature and the name, loaded like a panel row. */
  function Pin({ place }: { place: Place }): Node {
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
  }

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
    const [note, setNote] = React.useState('')
    React.useEffect(() => { api.workspace.setMainTabTitle(selected ? `${t('manifest.name')} · ${selected.name}` : t('manifest.name'), instanceId) }, [selected?.name, instanceId])

    const add = async (anchor: HTMLElement) => {
      setNote('')
      try {
        const place = await pickPlace(api, { anchor }, t)
        if (!place) return
        await addPlace(api, place)
        if (!home) await setHome(api, place)
        setChosen(place)
      } catch (error) { const key = error instanceof Error ? error.message : ''; setNote((t(key) === key ? t('serviceError') : t(key)).replace('“{value}”', '').replace('{value}', '')) }
    }

    const bar = h('div', { className: 'weather-page-bar', role: 'tablist', 'aria-label': t('settings.places.title') },
      ...places.map(place => h('button', {
        key: `${place.latitude},${place.longitude}`, type: 'button', role: 'tab', 'aria-selected': Boolean(selected && samePlace(selected, place)),
        className: `weather-chip${selected && samePlace(selected, place) ? ' selected' : ''}`, onClick: () => setChosen(place)
      }, home && samePlace(home, place) ? h(Icon, { shapes: HOME, size: 12 }) : null, place.name)),
      h('button', { type: 'button', className: 'weather-chip', onClick: (event: MouseEvent) => void add(event.currentTarget as HTMLElement) }, h(Icon, { shapes: PLUS, size: 12 }), t('panel.add')))

    if (!selected) {
      return h('div', { className: 'weather-page' }, bar,
        h('div', { className: 'weather-page-empty' }, h('span', null, t('page.empty')), note ? h('span', { role: 'status' }, note) : null))
    }
    const forecast = state.data?.forecast
    const isHome = Boolean(home && samePlace(home, selected))
    return h('div', { className: 'weather-page' }, bar,
      h('div', { className: 'weather-page-body' },
        h('div', { ref, className: 'weather-page-inner' },
          h('div', { className: 'weather-page-title' },
            h('h1', null, selected.name),
            h('span', null, placeDetails(selected)),
            h('button', { type: 'button', className: 'weather-text-btn', disabled: isHome, onClick: () => void setHome(api, selected) }, isHome ? t('home') : t('menu.setHome'))),
          note ? h('div', { className: 'weather-page-foot', role: 'status' }, note) : null,
          h(WeatherMap, { places, selected, onSelect: setChosen, renderPin: (place: Place) => h(Pin, { place }) }),
          !forecast ? h('div', { className: 'weather-fence' }, h('div', { className: 'weather-fence-empty' }, state.error ?? t('fence.loading')))
            : h(React.Fragment, null,
              h('div', { className: 'weather-fence' }, h(Now, { forecast, units, today: forecast.daily[0], format: preferences.format })),
              h(HourChart, { rows: forecast.hourly, units, format: preferences.format, language: preferences.language }),
              h(DayChart, { rows: forecast.daily, units, language: preferences.language }),
              h('div', { className: 'weather-fence' }, h(Days, { rows: forecast.daily, units, language: preferences.language }))),
          h('div', { className: 'weather-page-foot' },
            h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noreferrer' }, t('attribution')), ' · © OpenStreetMap contributors'))))
  }

  api.registerView('weather.page', Page)
}
