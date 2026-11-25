/**
 * `weather.panel` (left sidebar, its Icon Rail entry): the home place and the saved places with
 * their current weather. A click opens a place's forecast in the panel; "Add a place" opens the
 * app's address search, whose suggestions are clicked to add a place.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { HOME, OPEN, PLUS } from './icons'
import { openWeatherPage } from './page'
import { addPlace, allPlaces, pickPlace, readHome, readPlaces, removePlace, savePlaces, setHome } from './places'
import { placeDetails, samePlace, temperature, unitChoice, weatherCode, type Place } from './weather'

export const PANEL_CSS = `
.weather-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
.weather-panel-list { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 6px 12px; display: grid; align-content: start; gap: 2px; }
.weather-panel-note { padding: 6px 12px; color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-add { display: flex; align-items: center; gap: 6px; width: 100%; height: var(--search-field-height, 26px); box-sizing: border-box; padding: 0 8px; border: 1px solid var(--border-light); border-radius: var(--shell-control-radius, 6px); background: transparent; color: var(--text-tertiary, var(--text-secondary)); font: inherit; font-size: var(--small-font-size); text-align: left; cursor: pointer; }
.weather-add:hover { color: var(--text-color); }
.weather-add:focus-visible { outline: none; border-color: var(--accent-color); }
.weather-panel-row { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: 10px; width: 100%; min-height: 48px; box-sizing: border-box; padding: 6px 8px; border: 0; border-radius: var(--radius-sm, 4px); background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; }
.weather-panel-row:hover, .weather-panel-row.open { background: var(--hover-bg); }
.weather-panel-row:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
.weather-panel-row { --weather-mask-bg: var(--background-color, var(--container-color)); }
.weather-panel-row:hover, .weather-panel-row.open { --weather-mask-bg: var(--hover-bg); }
.weather-panel-name { display: grid; min-width: 0; }
.weather-panel-name b { display: flex; align-items: center; gap: 4px; font-weight: 600; color: var(--title-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-panel-name span, .weather-panel-range { color: var(--text-secondary); font-size: var(--small-font-size); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-panel-temp { display: grid; justify-items: end; font-variant-numeric: tabular-nums; }
.weather-panel-temp b { font-size: 1.25rem; font-weight: 400; color: var(--title-color); }
.weather-panel-detail .weather-fence { margin: 4px 0 8px; }
.weather-panel-detail .weather-fence-head { display: none; }
`

export function registerWeatherPanel(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Glyph, Icon, Weather, usePreferences, useWeather } = createWeatherViews(api, context)
  const spec = (place: Place): WeatherSpec => ({ kind: 'weather', target: { kind: 'saved', place }, name: '', view: 'forecast', days: 7, hours: 24, system: null })
  const problem = (error: unknown) => { const key = error instanceof Error ? error.message : ''; return t(key) === key ? t('serviceError') : t(key) }
  const key = (place: Place) => `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)}`

  function Row({ place, home, open, onToggle, onMenu }: { place: Place; home: boolean; open: boolean; onToggle: () => void; onMenu: (event: MouseEvent) => void }): Node {
    const ref = React.useRef<HTMLButtonElement>(null)
    const preferences = usePreferences()
    const fence = React.useMemo(() => spec(place), [place.latitude, place.longitude, place.name])
    const { state } = useWeather(fence, null, preferences.language, ref)
    const units = unitChoice(null, preferences.appUnits)
    const forecast = state.data?.forecast
    const today = forecast?.daily[0]
    const line = forecast ? t(weatherCode(forecast.current.code).key) : state.error ? state.error.replace('{value}', place.name) : t('fence.loading')
    return h('button', {
      ref, type: 'button', className: `weather-panel-row${open ? ' open' : ''}`, 'aria-expanded': open, title: placeDetails(place) || undefined,
      onClick: onToggle, onContextMenu: (event: MouseEvent) => { event.preventDefault(); onMenu(event) }
    },
    forecast ? h(Glyph, { code: forecast.current.code, isDay: forecast.current.isDay, size: 28 }) : h('span', { style: { width: 28 } }),
    h('span', { className: 'weather-panel-name' },
      h('b', null, place.name, home ? h('span', { title: t('home'), 'aria-label': t('home') }, h(Icon, { shapes: HOME, size: 12 })) : null),
      h('span', null, line)),
    forecast ? h('span', { className: 'weather-panel-temp' },
      h('b', null, temperature(forecast.current.temperature, units.temperature)),
      today ? h('span', { className: 'weather-panel-range' }, `${temperature(today.max, units.temperature)} / ${temperature(today.min, units.temperature)}`) : null) : null)
  }

  function Panel(): Node {
    usePreferences()
    const home = readHome(api)
    const places = allPlaces(api)
    const [open, setOpen] = React.useState<string | null>(null)
    const [note, setNote] = React.useState('')

    const add = async (anchor: HTMLElement) => {
      setNote('')
      try {
        const place = await pickPlace(api, { anchor }, t)
        if (!place) return
        if (places.some(other => samePlace(other, place))) { setNote(t('panel.duplicate').replace('{value}', place.name)); return }
        await addPlace(api, place)
        if (!home) await setHome(api, place)
        setOpen(key(place))
      } catch (error) { setNote(problem(error).replace('“{value}”', '').replace('{value}', '')) }
    }

    const menu = async (place: Place, event: MouseEvent) => {
      const saved = readPlaces(api)
      const index = saved.findIndex(other => samePlace(other, place))
      const isHome = Boolean(home && samePlace(home, place))
      const choice = await api.ui.openMenu([
        { id: 'page', label: t('menu.openPage'), icon: h(Icon, { shapes: OPEN, size: 14 }) },
        { id: 'home', label: t('menu.setHome'), icon: h(Icon, { shapes: HOME, size: 14 }), enabled: !isHome },
        { type: 'separator' },
        { id: 'up', label: t('menu.moveUp'), enabled: index > 0 },
        { id: 'down', label: t('menu.moveDown'), enabled: index >= 0 && index < saved.length - 1 },
        { id: 'copy', label: t('menu.copy') },
        { type: 'separator' },
        { id: 'remove', label: t('menu.remove'), danger: true }
      ], { x: event.clientX, y: event.clientY })
      if (choice === 'page') return openWeatherPage(api, place, false)
      if (choice === 'home') { if (index < 0) await addPlace(api, place); return setHome(api, place) }
      if (choice === 'copy') return api.ui.writeClipboardText(`\`\`\`weather\nname: ${place.name}\nlatitude: ${place.latitude}\nlongitude: ${place.longitude}\n\`\`\``).catch(() => {})
      if (choice === 'remove') { if (open === key(place)) setOpen(null); return removePlace(api, place) }
      if ((choice === 'up' || choice === 'down') && index >= 0) {
        const next = [...saved], other = choice === 'up' ? index - 1 : index + 1
        if (other < 0 || other >= next.length) return
        ;[next[index], next[other]] = [next[other], next[index]]
        await savePlaces(api, next)
      }
    }

    return h('div', { className: 'weather-panel' },
      h('div', { className: 'panel-header' },
        h('span', { className: 'panel-header-title' }, t('manifest.name')),
        h('div', { className: 'panel-toolbar' },
          h('button', { type: 'button', className: 'panel-tool-btn', title: t('menu.openPage'), 'aria-label': t('menu.openPage'), onClick: (event: MouseEvent) => openWeatherPage(api, home ?? places[0] ?? null, api.ui.hasModKey(event)) },
            h(Icon, { shapes: OPEN, size: 15 })))),
      h('div', { className: 'search-field-row' },
        h('button', { type: 'button', className: 'weather-add', onClick: (event: MouseEvent) => void add(event.currentTarget as HTMLElement) },
          h(Icon, { shapes: PLUS, size: 14 }), t('panel.add'))),
      note ? h('div', { className: 'weather-panel-note', role: 'status' }, note) : null,
      h('div', { className: 'weather-panel-list' },
        places.length ? places.map(place => h(React.Fragment, { key: key(place) },
          h(Row, { place, home: Boolean(home && samePlace(home, place)), open: open === key(place), onToggle: () => setOpen(open === key(place) ? null : key(place)), onMenu: event => void menu(place, event) }),
          open === key(place) ? h('div', { className: 'weather-panel-detail' }, h(Weather, { fence: spec(place) })) : null))
          : h('div', { className: 'weather-panel-note' }, t('panel.empty'))))
  }

  api.registerView('weather.panel', Panel)
}
