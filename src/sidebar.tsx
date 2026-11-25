/**
 * `weather.today` (right sidebar): always opens on the home place, so the weather is in place from
 * the start. A click on the place name in the header shows the left sidebar's place list in place of
 * the forecast (25 Nov: integrated, no dropdown and no chevron); a click on a place shows its forecast. Without a home place the view asks for one with the app's address field, whose
 * suggestions are clicked to choose.
 */
import type { AddressValue, ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { openWeatherPage } from './page'
import { addPlace, allPlaces, readHome, resolvePlace, setHome } from './places'
import { placeDetails, samePlace, type Place } from './weather'
import { createPlaceList } from './panel'

export const SIDEBAR_CSS = `
.weather-today { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; }
.weather-today-place[aria-pressed="true"] { background: var(--hover-bg); }
.weather-today-bar { display: flex; align-items: center; gap: 4px; flex: none; height: var(--app-bar-height, 38px); box-sizing: border-box; padding: 0 6px; border-bottom: 1px solid var(--border-light); }
.weather-today-place { display: inline-flex; align-items: center; gap: 5px; min-width: 0; height: 26px; padding: 0 8px; border: 0; border-radius: var(--radius-sm, 4px); background: transparent; color: var(--title-color); font: inherit; font-weight: 600; cursor: pointer; }
.weather-today-place:hover { background: var(--hover-bg); }
.weather-today-place span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-today-bar .plugin-open-page { margin-left: auto; }
.weather-today-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0; }
/* The forecast sits on the sidebar itself (25 Nov): no card border, corners or own background; hairlines separate its parts.
   Order: the sky and temperature in one row, the hours, wind, gusts and the other facts, then the days. */
.weather-today-body .weather-fence { display: flex; flex-direction: column; margin: 0; border: 0; border-radius: 0; background: transparent; --weather-mask-bg: var(--sidebar-bg, var(--container-color)); }
.weather-today-body .weather-fence-head { display: none; }
.weather-today-body .weather-fence-now { display: contents; }
.weather-today-body .weather-fence-main { order: 0; gap: 10px; padding: 10px 12px 14px; border-bottom: 1px solid var(--border-light); }
.weather-today-body .weather-fence-temp { font-size: 2rem; }
.weather-today-body .weather-fence-main .weather-svg { width: 34px; height: 34px; }
.weather-today-body .weather-fence-desc b { font-size: var(--normal-font-size, 0.95rem); }
.weather-today-body .weather-fence-hours { order: 1; scrollbar-width: none; }
.weather-today-body .weather-fence-hour { flex: 1 0 48px; padding: 10px 2px; }
.weather-today-body .weather-fence-days { order: 3; column-gap: 0; }
.weather-today-body .weather-fence-day > span { padding: 8px 10px 8px 0; }
.weather-today-body .weather-fence-day > span:first-child { padding-left: 12px; }
.weather-today-body .weather-fence-day > span:last-child { padding-right: 12px; }
.weather-today-body .weather-fence-facts { order: 2; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; margin: 0; padding: 12px; border-bottom: 1px solid var(--border-light); }
.weather-today-body .weather-fence-fact { flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; }
.weather-today-body .weather-fence-fact > span:first-child { font-size: var(--smaller-font-size, 0.75rem); }
.weather-today-body .weather-fence-fact > span:last-child { color: var(--title-color); }
.weather-today-body .weather-fence-empty { order: 0; }
.weather-today-body .weather-fence-foot { order: 4; border-top: 0; padding: 10px 12px 14px; }
.weather-today-setup { display: grid; gap: 8px; padding: 12px 8px; color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-today-setup b { color: var(--title-color); font-size: var(--normal-font-size, 0.95rem); }
`

export function registerWeatherSidebar(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Weather, usePreferences } = createWeatherViews(api, context)
  const { Places } = createPlaceList(api, context)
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

    const [listing, setListing] = React.useState(false)

    if (!place) return h('div', { className: 'weather-today' }, h(Setup))
    return h('div', { className: 'weather-today' },
      h('div', { className: 'weather-today-bar' },
        h('button', { type: 'button', className: 'weather-today-place', 'aria-pressed': listing, title: [placeDetails(place), t('today.switch')].filter(Boolean).join(' · '), onClick: () => setListing(!listing) },
          h('span', null, place.name)),
        h('button', {
          type: 'button', className: 'plugin-open-page', title: t('menu.openPage'), 'aria-label': t('menu.openPage'),
          onClick: (event: MouseEvent) => openWeatherPage(api, place, api.ui.hasModKey(event)),
          onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openWeatherPage(api, place, true) } }
        })),
      listing
        ? h(Places, { active: place, onOpen: (other: Place) => { setChosen(other); setListing(false) } })
        : h('div', { className: 'weather-today-body' },
        h(Weather, { key: `${place.latitude},${place.longitude}`, fence: spec(place) })))
  }

  api.registerView('weather.today', Today)
}
