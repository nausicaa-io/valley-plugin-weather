/**
 * `weather.settings`: the home place and the saved places. Places are chosen with the app's address
 * field (`api.ui.settings.AddressField`), drawn in the plugin's own document so typing stays fast,
 * with suggestions to click; typed text without a pick is looked up with Open-Meteo's geocoding.
 */
import type { AddressValue, ValleyPluginApi } from '@valley/plugin-sdk'
import type { WeatherFenceContext } from './fence'
import { addPlace, readHome, readPlaces, removePlace, resolvePlace, savePlaces, setHome } from './places'
import { placeDetails, samePlace, type Place } from './weather'

export const SETTINGS_CSS = `
.weather-settings-list { display: grid; gap: 2px; margin-top: 6px; }
.weather-settings-place { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; gap: 8px; min-height: 36px; padding: 2px 4px 2px 8px; border-radius: var(--radius-sm, 4px); }
.weather-settings-place:hover { background: var(--hover-bg); }
.weather-settings-place b { font-weight: 500; color: var(--title-color); }
.weather-settings-place span { color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-settings-actions { display: flex; gap: 2px; }
.weather-settings-actions button { height: 24px; min-width: 24px; padding: 0 6px; border: 0; border-radius: var(--radius-sm, 4px); background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--small-font-size); cursor: pointer; }
.weather-settings-actions button:hover:not(:disabled) { background: var(--hover-bg); color: var(--text-color); }
.weather-settings-actions button:disabled { opacity: 0.4; cursor: default; }
.weather-settings-note { margin-top: 4px; color: var(--tint-red-text, var(--text-secondary)); font-size: var(--small-font-size); }
.weather-settings-field { width: min(100%, 360px); }
`

export function registerWeatherSettings(api: ValleyPluginApi, { t }: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>

  function useSettings() {
    const [, bump] = React.useReducer((value: number) => value + 1, 0)
    React.useEffect(() => api.settings.subscribe(bump), [])
    return { home: readHome(api), places: readPlaces(api) }
  }

  function Settings(): Node {
    const { Section, Row, AddressField } = api.ui.settings
    const { home, places } = useSettings()
    const [note, setNote] = React.useState('')
    const [round, setRound] = React.useState(0)
    const fail = (error: unknown, text: string) => { const key = error instanceof Error ? error.message : ''; setNote((t(key) === key ? t('serviceError') : t(key)).replace('{value}', text)) }

    const chooseHome = async (value: AddressValue) => {
      setNote('')
      if (!value.text.trim()) { await setHome(api, null); return }
      try {
        const place = await resolvePlace(api, value)
        if (!place) return
        await addPlace(api, place)
        await setHome(api, place)
      } catch (error) { fail(error, value.text) }
    }
    const add = async (value: AddressValue) => {
      setNote('')
      if (!value.text.trim()) return
      try {
        const place = await resolvePlace(api, value)
        if (!place) return
        if (places.some(other => samePlace(other, place))) { setNote(t('panel.duplicate').replace('{value}', place.name)); return }
        await addPlace(api, place)
        if (!home) await setHome(api, place)
      } catch (error) { fail(error, value.text) } finally { setRound(value => value + 1) }
    }
    const move = async (index: number, step: -1 | 1) => {
      const next = [...places], other = index + step
      if (other < 0 || other >= next.length) return
      ;[next[index], next[other]] = [next[other], next[index]]
      await savePlaces(api, next)
    }
    const homeValue: AddressValue | string = home ? { text: [home.name, home.region, home.country].filter(Boolean).join(', '), place: { name: home.name, region: home.region || undefined, country: home.country || undefined, latitude: home.latitude, longitude: home.longitude } } : ''

    const row = (place: Place, index: number) => h('div', { key: `${place.latitude},${place.longitude}`, className: 'weather-settings-place' },
      h('div', null, h('b', null, place.name), placeDetails(place) ? h('span', null, ` · ${placeDetails(place)}`) : null, home && samePlace(home, place) ? h('span', null, ` · ${t('home')}`) : null),
      h('div', { className: 'weather-settings-actions' },
        h('button', { type: 'button', disabled: Boolean(home && samePlace(home, place)), onClick: () => void setHome(api, place) }, t('menu.setHome')),
        h('button', { type: 'button', disabled: index === 0, title: t('menu.moveUp'), 'aria-label': t('menu.moveUp'), onClick: () => void move(index, -1) }, '↑'),
        h('button', { type: 'button', disabled: index === places.length - 1, title: t('menu.moveDown'), 'aria-label': t('menu.moveDown'), onClick: () => void move(index, 1) }, '↓'),
        h('button', { type: 'button', title: t('menu.remove'), 'aria-label': `${t('menu.remove')} ${place.name}`, onClick: () => void removePlace(api, place) }, '×')))

    return h(React.Fragment, null,
      h(Section, { title: t('manifest.name') },
        h(Row, { title: t('settings.home.title'), description: t('settings.home.description') },
          h('div', { className: 'weather-settings-field' },
            h(AddressField, { key: home ? `${home.latitude},${home.longitude}` : 'none', value: homeValue, onChange: (value: AddressValue) => void chooseHome(value), ariaLabel: t('settings.home.title'), placeholder: t('settings.home.placeholder'), preview: true }))),
        h(Row, { title: t('settings.places.title'), description: t('settings.places.description') },
          h('div', { className: 'weather-settings-field' },
            h(AddressField, { key: `add-${round}`, value: '', onChange: (value: AddressValue) => void add(value), ariaLabel: t('panel.add'), placeholder: t('panel.add'), ...(home ? { bias: { latitude: home.latitude, longitude: home.longitude } } : {}) }))),
        note ? h('div', { className: 'weather-settings-note', role: 'status' }, note) : null,
        places.length ? h('div', { className: 'weather-settings-list' }, places.map(row)) : null,
        h(Row, { title: t('settings.data.title'), description: t('settings.data.description') })))
  }

  api.registerView('weather.settings', Settings)
}
