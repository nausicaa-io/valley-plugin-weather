/**
 * `weather.panel` (left sidebar, its Icon Rail entry): the saved places with their current weather.
 * A click opens a place's forecast in the panel; the search field adds a place once Open-Meteo knows it.
 * Places are saved in the hidden `places` setting as written; without any, the Default location shows.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { temperature, unitChoice, weatherCode, type Place } from './weather'

export const PANEL_CSS = `
.weather-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
.weather-panel-list { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 6px 12px; display: grid; align-content: start; gap: 2px; }
.weather-panel-note { padding: 6px 12px; color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-panel-row { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: 10px; width: 100%; min-height: 48px; box-sizing: border-box; padding: 6px 8px; border: 0; border-radius: var(--radius-sm, 4px); background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; }
.weather-panel-row:hover, .weather-panel-row.open { background: var(--hover-bg); }
.weather-panel-row:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
.weather-panel-row svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.weather-panel-row svg .weather-mask { fill: var(--background-color, var(--container-color)); }
.weather-panel-row:hover svg .weather-mask, .weather-panel-row.open svg .weather-mask { fill: var(--hover-bg); }
.weather-panel-row svg .weather-dot { fill: currentColor; stroke: none; }
.weather-panel-name { display: grid; min-width: 0; }
.weather-panel-name b { font-weight: 600; color: var(--title-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-panel-name span, .weather-panel-range { color: var(--text-secondary); font-size: var(--small-font-size); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-panel-temp { display: grid; justify-items: end; font-variant-numeric: tabular-nums; }
.weather-panel-temp b { font-size: 1.25rem; font-weight: 400; color: var(--title-color); }
.weather-panel-detail .weather-fence { margin: 4px 0 8px; }
.weather-panel-detail .weather-fence-head { display: none; }
`

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/** The saved places from the setting, without blanks or repeats. */
export function savedPlaces(value: unknown): string[] {
  const seen = new Set<string>()
  return (Array.isArray(value) ? value : []).filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0 && entry.length <= 100)
    .map(entry => entry.trim()).filter(entry => !seen.has(fold(entry)) && Boolean(seen.add(fold(entry))))
}

export function registerWeatherPanel(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Glyph, Weather, usePreferences, useWeather } = createWeatherViews(api, context)
  const spec = (query: string): WeatherSpec => ({ kind: 'weather', target: { kind: 'place', query }, name: '', view: 'forecast', days: 7, hours: 24, system: null })

  function Row({ query, open, onToggle, onMenu }: { query: string; open: boolean; onToggle: () => void; onMenu: (event: MouseEvent) => void }): Node {
    const ref = React.useRef<HTMLButtonElement>(null)
    const preferences = usePreferences()
    const fence = React.useMemo(() => spec(query), [query])
    const { state } = useWeather(fence, '', preferences.language, ref)
    const units = unitChoice(null, preferences.appUnits)
    const forecast = state.data?.forecast
    const today = forecast?.daily[0]
    const place = state.data?.place
    const where = place ? [place.region && fold(place.region) !== fold(place.name) ? place.region : '', place.country].filter(Boolean).join(', ') : ''
    const line = forecast ? t(weatherCode(forecast.current.code).key) : state.error ? state.error.replace('{value}', query) : t('fence.loading')
    return h('button', {
      ref, type: 'button', className: `weather-panel-row${open ? ' open' : ''}`, 'aria-expanded': open, title: where || undefined,
      onClick: onToggle, onContextMenu: (event: MouseEvent) => { event.preventDefault(); onMenu(event) }
    },
    forecast ? h(Glyph, { code: forecast.current.code, isDay: forecast.current.isDay, size: 28 }) : h('span', { style: { width: 28 } }),
    h('span', { className: 'weather-panel-name' }, h('b', null, query), h('span', null, line)),
    forecast ? h('span', { className: 'weather-panel-temp' },
      h('b', null, temperature(forecast.current.temperature, units.temperature)),
      today ? h('span', { className: 'weather-panel-range' }, `${temperature(today.max, units.temperature)} / ${temperature(today.min, units.temperature)}`) : null) : null)
  }

  function Panel(): Node {
    const preferences = usePreferences()
    const saved = savedPlaces(api.settings.get().places)
    const places = saved.length ? saved : preferences.defaultLocation ? [preferences.defaultLocation] : []
    const [open, setOpen] = React.useState<string | null>(null)
    const [query, setQuery] = React.useState('')
    const [note, setNote] = React.useState('')
    const [busy, setBusy] = React.useState(false)
    const save = (next: string[]) => api.settings.set('places', next)

    const add = async () => {
      const name = query.trim()
      if (!name || busy) return
      if (places.some(entry => fold(entry) === fold(name))) { setNote(t('panel.duplicate').replace('{value}', name)); return }
      setBusy(true)
      try {
        const place = await api.backend.call<Place | null>('geocode', { query: name, language: preferences.language })
        if (!place) { setNote(t('fence.noPlace').replace('{value}', name)); return }
        await save([...places, name])
        setQuery(''); setNote(''); setOpen(name)
      } catch (error) {
        const key = error instanceof Error ? error.message : ''
        setNote(t(key) === key ? t('serviceError') : t(key))
      } finally { setBusy(false) }
    }

    const menu = async (name: string, event: MouseEvent) => {
      if (!saved.length) return
      const index = places.indexOf(name)
      const choice = await api.ui.openMenu([
        { id: 'up', label: t('menu.moveUp'), enabled: index > 0 },
        { id: 'down', label: t('menu.moveDown'), enabled: index < places.length - 1 },
        { id: 'copy', label: t('menu.copy') },
        { type: 'separator' },
        { id: 'remove', label: t('menu.remove'), danger: true }
      ], { x: event.clientX, y: event.clientY })
      if (choice === 'copy') { await api.ui.writeClipboardText(`\`\`\`weather\nlocation: ${name}\n\`\`\``).catch(() => {}); return }
      const next = [...places]
      if (choice === 'up' && index > 0) [next[index - 1], next[index]] = [next[index], next[index - 1]]
      else if (choice === 'down' && index < places.length - 1) [next[index + 1], next[index]] = [next[index], next[index + 1]]
      else if (choice === 'remove') { next.splice(index, 1); if (open === name) setOpen(null) }
      else return
      await save(next)
    }

    return h('div', { className: 'weather-panel' },
      h('div', { className: 'panel-header' }, h('span', { className: 'panel-header-title' }, t('manifest.name'))),
      h('form', { className: 'search-field-row', onSubmit: (event: SubmitEvent) => { event.preventDefault(); void add() } },
        h('div', { className: 'search-field' },
          h('svg', { className: 'search-field-icon', viewBox: '0 0 24 24', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': true },
            h('circle', { cx: 11, cy: 11, r: 7 }), h('path', { d: 'M20 20l-4-4' })),
          h('input', {
            className: 'search-field-input', value: query, placeholder: t('panel.add'), 'aria-label': t('panel.add'), maxLength: 100, disabled: busy,
            onChange: (event: Event) => { setQuery((event.target as HTMLInputElement).value); setNote('') }
          }))),
      note ? h('div', { className: 'weather-panel-note', role: 'status' }, note) : null,
      h('div', { className: 'weather-panel-list' },
        places.length ? places.map(name => h(React.Fragment, { key: name },
          h(Row, { query: name, open: open === name, onToggle: () => setOpen(open === name ? null : name), onMenu: event => void menu(name, event) }),
          open === name ? h('div', { className: 'weather-panel-detail' }, h(Weather, { fence: spec(name) })) : null))
          : h('div', { className: 'weather-panel-note' }, t('panel.empty'))))
  }

  api.registerView('weather.panel', Panel)
}
