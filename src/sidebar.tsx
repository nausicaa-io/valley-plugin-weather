/**
 * `weather.today` (right sidebar): always opens on the home place, so the weather is in place from
 * the start. The header names the place and switches to another saved place; the body is the
 * forecast. Without a home place the view asks for one with the app's address field, whose
 * suggestions are clicked to choose.
 */
import type { AddressValue, ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { HOME, OPEN } from './icons'
import { openWeatherPage } from './page'
import { addPlace, allPlaces, pickPlace, readHome, resolvePlace, setHome } from './places'
import { placeDetails, samePlace, type Place } from './weather'

export const SIDEBAR_CSS = `
.weather-today { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.weather-today-bar { display: flex; align-items: center; gap: 4px; flex: none; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 6px; border-bottom: 1px solid var(--border-light); }
.weather-today-place { display: inline-flex; align-items: center; gap: 5px; min-width: 0; height: 26px; padding: 0 8px; border: 0; border-radius: var(--radius-sm, 4px); background: transparent; color: var(--title-color); font: inherit; font-weight: 600; cursor: pointer; }
.weather-today-place:hover { background: var(--hover-bg); }
.weather-today-place span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-today-place::after { content: ''; flex: none; width: 6px; height: 6px; margin-left: 2px; border-right: 1.5px solid var(--text-secondary); border-bottom: 1.5px solid var(--text-secondary); transform: rotate(45deg) translateY(-2px); }
.weather-today-bar .panel-tool-btn { margin-left: auto; }
.weather-today-body { flex: 1; min-height: 0; overflow-y: auto; padding: 6px 6px 12px; }
.weather-today-body .weather-fence { margin: 0; }
.weather-today-body .weather-fence-head { display: none; }
.weather-today-detail { padding: 2px 6px 8px; color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-today-setup { display: grid; gap: 8px; padding: 12px 8px; color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-today-setup b { color: var(--title-color); font-size: var(--normal-font-size, 0.95rem); }
`

export function registerWeatherSidebar(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, Weather, usePreferences } = createWeatherViews(api, context)
  const spec = (place: Place): WeatherSpec => ({ kind: 'weather', target: { kind: 'saved', place }, name: '', view: 'forecast', days: 7, hours: 24, system: null })

  function Setup(): Node {
    const { AddressField } = api.ui.settings
    const [note, setNote] = React.useState('')
    const choose = async (value: AddressValue) => {
      setNote('')
      try {
        const place = await resolvePlace(api, value)
        if (!place) return
        await addPlace(api, place)
        await setHome(api, place)
      } catch (error) { const key = error instanceof Error ? error.message : ''; setNote((t(key) === key ? t('serviceError') : t(key)).replace('{value}', value.text)) }
    }
    return h('div', { className: 'weather-today-setup' },
      h('b', null, t('today.setupTitle')),
      h('span', null, t('today.setupText')),
      h(AddressField, { value: '', onChange: (value: AddressValue) => void choose(value), ariaLabel: t('settings.home.title'), placeholder: t('settings.home.placeholder'), preview: true }),
      note ? h('span', { role: 'status' }, note) : null)
  }

  function Today(): Node {
    usePreferences()
    const home = readHome(api)
    const places = allPlaces(api)
    const [chosen, setChosen] = React.useState<Place | null>(null)
    const place = chosen && places.some(other => samePlace(other, chosen)) ? chosen : home ?? places[0] ?? null

    const switchPlace = async (anchor: HTMLElement) => {
      const items = places.map((other, index) => ({
        id: String(index), label: other.name, description: placeDetails(other) || undefined, type: 'radio' as const,
        checked: Boolean(place && samePlace(other, place)), icon: home && samePlace(home, other) ? h(Icon, { shapes: HOME, size: 14 }) : undefined
      }))
      const choice = await api.ui.openMenu([...items, { type: 'separator' }, { id: 'add', label: t('panel.add') }], { anchor })
      if (choice === 'add') {
        const added = await pickPlace(api, { anchor }, t).catch(() => null)
        if (!added) return
        await addPlace(api, added)
        setChosen(added)
      } else if (choice !== null) setChosen(places[Number(choice)] ?? null)
    }

    if (!place) return h('div', { className: 'weather-today' }, h(Setup))
    return h('div', { className: 'weather-today' },
      h('div', { className: 'weather-today-bar' },
        h('button', { type: 'button', className: 'weather-today-place', 'aria-haspopup': 'menu', title: t('today.switch'), onClick: (event: MouseEvent) => void switchPlace(event.currentTarget as HTMLElement) },
          home && samePlace(home, place) ? h(Icon, { shapes: HOME, size: 13 }) : null, h('span', null, place.name)),
        h('button', { type: 'button', className: 'panel-tool-btn', title: t('menu.openPage'), 'aria-label': t('menu.openPage'), onClick: (event: MouseEvent) => openWeatherPage(api, place, api.ui.hasModKey(event)) },
          h(Icon, { shapes: OPEN, size: 15 }))),
      h('div', { className: 'weather-today-body' },
        placeDetails(place) ? h('div', { className: 'weather-today-detail' }, placeDetails(place)) : null,
        h(Weather, { key: `${place.latitude},${place.longitude}`, fence: spec(place) })))
  }

  api.registerView('weather.today', Today)
}
