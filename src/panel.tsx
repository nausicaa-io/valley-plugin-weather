/**
 * `weather.panel` (left sidebar, its Icon Rail entry): the home place and the saved places with
 * their current weather, as one list drawn like Study's place list (full width, a hairline under
 * each row). A click opens the place's Weather page; the row of the page in the focused tab is
 * selected. Rows are dragged to a new place (the shared insertion line shows where they land). The
 * search field under the header adds a place: while it holds text the places give way to the app's
 * address suggestions (`api.address.search`) as rows of the sidebar itself, never a popover (25 Nov);
 * a click, Enter or the + beside the field adds the highlighted one, Escape goes back to the places.
 */
import type { AddressSearchResponse, AddressSuggestion, AddressValue, ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext, type WeatherSpec } from './fence'
import { ARROW_DOWN, ARROW_UP, CLOSE, COPY, HOME, PLUS, SEARCH, TRASH } from './icons'
import { instancePoint, openWeatherPage } from './page'
import { addPlace, allPlaces, readHome, readPlaces, removePlace, resolvePlace, savePlaces, setHome } from './places'
import { placeDetails, samePlace, temperature, unitChoice, weatherCode, type Place } from './weather'

export const PANEL_CSS = `
.weather-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
.weather-places { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; }
.weather-panel-actions { display: flex; align-items: center; gap: 2px; margin-left: auto; }
.weather-panel-add { border-bottom: 1px solid var(--border-light); }
.weather-panel-add .search-field { flex: 1 1 auto; width: auto; }
.weather-panel-add .search-field-icon { display: flex; color: var(--search-field-placeholder, var(--text-secondary)); }
.weather-panel-add .search-field-action { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--text-secondary); cursor: pointer; }
.weather-panel-add .search-field-action:hover { background: var(--hover-bg); color: var(--text-color); }
/* Suggestions are rows of the sidebar, drawn like the place rows. */
.weather-search-row { display: grid; gap: 1px; width: 100%; box-sizing: border-box; margin: 0; padding: 8px 12px; border: 0; border-bottom: 1px solid var(--border-light); border-radius: 0; background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; }
.weather-search-row:hover { background: color-mix(in srgb, var(--title-color) 5%, transparent); }
.weather-search-row.highlighted { background: var(--accent-tint-bg); }
.weather-search-row.highlighted b { color: var(--accent-color); }
.weather-search-row b { font-weight: 600; color: var(--title-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-search-row span { color: var(--text-secondary); font-size: var(--smaller-font-size); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-search-row:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
.weather-search-credit { padding: 8px 12px; color: var(--text-tertiary, var(--text-secondary)); font-size: var(--smaller-font-size); }
.weather-panel-list { position: relative; flex: 1; min-height: 0; overflow-y: auto; padding: 0; }
.weather-panel-list.is-dragging, .weather-panel-list.is-dragging .weather-panel-row { cursor: grabbing; }
.weather-panel-row.dragged { opacity: 0.45; }
.weather-panel-drop { position: absolute; left: 0; right: 0; height: var(--drop-knob, 8px); background: var(--drop-indicator-fill, var(--accent-color)); pointer-events: none; z-index: 2; }
.weather-panel-note { padding: 10px 12px; color: var(--text-secondary); font-size: var(--small-font-size); }
.weather-panel-row { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; margin: 0; padding: 8px 12px; border: 0; border-bottom: 1px solid var(--border-light); border-radius: 0; background: transparent; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; transition: background-color 120ms ease-out; --weather-mask-bg: var(--background-color, var(--container-color)); }
.weather-panel-row:hover { background: color-mix(in srgb, var(--title-color) 5%, transparent); --weather-mask-bg: color-mix(in srgb, var(--title-color) 5%, var(--background-color, var(--container-color))); }
.weather-panel-row:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
.weather-panel-row.active { background: var(--accent-tint-bg); --weather-mask-bg: color-mix(in srgb, var(--accent-color) 15%, var(--background-color, var(--container-color))); }
.weather-panel-row.active .weather-panel-name b { color: var(--accent-color); }
@media (prefers-reduced-motion: reduce) { .weather-panel-row { transition: none; } }
.weather-panel-name { display: grid; gap: 1px; min-width: 0; }
.weather-panel-name b { display: flex; align-items: center; gap: 4px; min-width: 0; font-weight: 600; color: var(--title-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-panel-name span, .weather-panel-range { color: var(--text-secondary); font-size: var(--smaller-font-size); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-panel-temp { display: grid; gap: 1px; justify-items: end; font-variant-numeric: tabular-nums; }
.weather-panel-temp b { font-size: 1.05rem; font-weight: 400; color: var(--title-color); }
/* While a row loads it keeps its loaded shape: the same lines hold shimmering bars (the app's skeleton look), so the row never changes height. */
.weather-skeleton { display: inline-block; height: 0.9em; vertical-align: middle; border-radius: 6px; background: linear-gradient(90deg, var(--hover-bg) 25%, var(--border-light) 50%, var(--hover-bg) 75%); background-size: 200% 100%; animation: weather-shimmer 1.2s ease-in-out infinite; }
.weather-skeleton.glyph { width: 24px; height: 24px; }
@keyframes weather-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .weather-skeleton { animation: none; } }
`

/** The place list shared by the left panel and the right sidebar (25 Nov): search field, saved places with their weather, drag to reorder. */
export function createPlaceList(api: ValleyPluginApi, context: WeatherFenceContext) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Glyph, Icon, usePreferences, useWeather } = createWeatherViews(api, context)
  const spec = (place: Place): WeatherSpec => ({ kind: 'weather', target: { kind: 'saved', place }, name: '', view: 'forecast', days: 7, hours: 24, system: null })
  const problem = (error: unknown) => { const key = error instanceof Error ? error.message : ''; return t(key) === key ? t('serviceError') : t(key) }
  const key = (place: Place) => `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)}`

  /**
   * The place shown by this plugin's page in the focused workspace tab (home for a page without one), followed live. Every
   * app state change notifies, so the place is compared by value and the list is drawn again only when it really moves.
   */
  function useActivePlace(home: Place | null): { latitude: number; longitude: number } | null {
    const read = () => { const tab = api.getState().activePluginTab; return tab?.pluginId === api.pluginId ? (tab.instanceId ? instancePoint(tab.instanceId) : home) : null }
    const [active, setActive] = React.useState(read)
    const shown = React.useRef(active)
    React.useEffect(() => {
      const follow = () => {
        const next = read(), current = shown.current
        if (next === current || (next && current && next.latitude === current.latitude && next.longitude === current.longitude)) return
        shown.current = next
        setActive(next)
      }
      follow()
      return api.subscribe(follow)
    }, [home?.latitude, home?.longitude])
    return active
  }

  /** What a row asks of its list; one object for the list's lifetime, so a row is drawn again only when its own props change. */
  interface RowActions { open(place: Place, event: MouseEvent): void; menu(place: Place, event: MouseEvent): void; press(index: number, event: PointerEvent): void; suppressed(): boolean }

  const Row = React.memo(function Row({ place, index, active, dragged, actions }: { place: Place; index: number; active: boolean; dragged: boolean; actions: RowActions }): Node {
    const ref = React.useRef<HTMLButtonElement>(null)
    const preferences = usePreferences()
    const fence = React.useMemo(() => spec(place), [place.latitude, place.longitude, place.name])
    const { state } = useWeather(fence, null, preferences.language, ref)
    const units = unitChoice(null, preferences.appUnits)
    const forecast = state.data?.forecast
    const today = forecast?.daily[0]
    const loading = !forecast && !state.error
    const bar = (width: string) => h('i', { className: 'weather-skeleton', style: { width }, 'aria-hidden': true })
    const line = forecast ? t(weatherCode(forecast.current.code).key) : state.error ? state.error.replace('{value}', place.name) : bar('5.5em')
    return h('button', {
      ref, type: 'button', className: `weather-panel-row${active ? ' active' : ''}${dragged ? ' dragged' : ''}`, 'aria-current': active ? 'page' : undefined, title: placeDetails(place) || undefined,
      onPointerDown: (event: PointerEvent) => actions.press(index, event),
      onClick: (event: MouseEvent) => { if (!actions.suppressed()) actions.open(place, event) },
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openWeatherPage(api, place, true) } },
      onContextMenu: (event: MouseEvent) => { event.preventDefault(); actions.menu(place, event) },
      'aria-busy': loading || undefined
    },
    forecast ? h(Glyph, { code: forecast.current.code, isDay: forecast.current.isDay, size: 24 }) : loading ? h('i', { className: 'weather-skeleton glyph', 'aria-hidden': true }) : h('span', { style: { width: 24 } }),
    h('span', { className: 'weather-panel-name' },
      h('b', null, place.name),
      h('span', null, line)),
    // The temperature column is always there (bars while loading, blank after an error), so every row has the same two-line height.
    h('span', { className: 'weather-panel-temp' },
      h('b', null, forecast ? temperature(forecast.current.temperature, units.temperature) : loading ? bar('1.6em') : '\u00a0'),
      h('span', { className: 'weather-panel-range' }, forecast && today ? `${temperature(today.max, units.temperature)} / ${temperature(today.min, units.temperature)}` : loading ? bar('4.2em') : '\u00a0')))
  })

  /** The list itself; `active` is the place to mark, `onOpen` answers a click on a row. */
  function Places({ active, onOpen }: { active: { latitude: number; longitude: number } | null; onOpen: (place: Place, event: MouseEvent) => void }): Node {
    usePreferences()
    const home = readHome(api)
    const places = allPlaces(api)
    const [note, setNote] = React.useState('')
    const listRef = React.useRef<HTMLDivElement>(null)
    const press = React.useRef<{ pointer: number; from: number; y: number; moving: boolean } | null>(null)
    const suppress = React.useRef(false)
    const [drag, setDrag] = React.useState<{ from: number; to: number; line: number } | null>(null)

    // Where a row dropped at `clientY` lands: before the first row whose middle is below the pointer, and the seam to draw.
    const dropAt = (clientY: number): { to: number; line: number } => {
      const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('.weather-panel-row') ?? [])]
      const to = rows.findIndex(row => { const box = row.getBoundingClientRect(); return clientY < box.top + box.height / 2 })
      const index = to < 0 ? rows.length : to
      const last = rows[rows.length - 1]
      return { to: index, line: index < rows.length ? rows[index].offsetTop : last ? last.offsetTop + last.offsetHeight : 0 }
    }
    const endDrag = (event: PointerEvent, drop: boolean) => {
      const from = press.current
      press.current = null
      if (!from?.moving) return
      setDrag(null)
      suppress.current = true
      setTimeout(() => { suppress.current = false }, 0)
      if (!drop) return
      const { to } = dropAt(event.clientY)
      const target = to > from.from ? to - 1 : to
      if (target === from.from) return
      const next = [...places]
      const [moved] = next.splice(from.from, 1)
      next.splice(target, 0, moved)
      void savePlaces(api, next)
    }

    // The search field: suggestions replace the places while it holds text; one search runs at a time and only the latest text waits.
    const inputRef = React.useRef<HTMLInputElement>(null)
    const [query, setQuery] = React.useState('')
    const [results, setResults] = React.useState<(AddressSearchResponse & { query: string }) | null>(null)
    const [highlight, setHighlight] = React.useState(0)
    const search = React.useRef<{ busy: boolean; next: string | null }>({ busy: false, next: null })
    const searching = query.trim() !== ''
    React.useEffect(() => {
      const text = query.trim()
      if (text.length < 3) { search.current.next = null; setResults(null); return }
      let alive = true
      const run = (value: string) => {
        search.current.busy = true
        api.address.search(value, { limit: 8, ...(home ? { bias: { latitude: home.latitude, longitude: home.longitude } } : {}) })
          .catch((): AddressSearchResponse => ({ status: 'unavailable', suggestions: [], attribution: '' }))
          .then(response => {
            search.current.busy = false
            const waiting = search.current.next
            search.current.next = null
            if (waiting && waiting !== value) return run(waiting)
            if (alive) { setResults({ ...response, query: value }); setHighlight(0) }
          })
      }
      const timer = setTimeout(() => { if (search.current.busy) search.current.next = text; else run(text) }, 250)
      return () => { alive = false; clearTimeout(timer) }
    }, [query, home?.latitude, home?.longitude])
    const clear = () => { setQuery(''); setResults(null); setHighlight(0) }
    const save = async (place: Place | null) => {
      if (!place) return
      if (places.some(other => samePlace(other, place))) { setNote(t('panel.duplicate').replace('{value}', place.name)); return }
      await addPlace(api, place)
      if (!home) await setHome(api, place)
    }
    const addValue = async (value: AddressValue) => {
      setNote('')
      try { await save(await resolvePlace(api, value)); clear() } catch (error) { setNote(problem(error).replace('{value}', value.text)) }
    }
    const shown = results && results.query === query.trim() ? results.suggestions : []
    const choose = (suggestion: AddressSuggestion) => void addValue({ text: suggestion.text, place: suggestion.place })
    // Enter and the + add the highlighted suggestion, or look the typed text up when there is none.
    const commit = () => {
      if (!searching) { inputRef.current?.focus(); return }
      const pick = shown[highlight]
      if (pick) choose(pick); else void addValue({ text: query.trim() })
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown' && shown.length) { event.preventDefault(); setHighlight(current => Math.min(shown.length - 1, current + 1)) }
      else if (event.key === 'ArrowUp' && shown.length) { event.preventDefault(); setHighlight(current => Math.max(0, current - 1)) }
      else if (event.key === 'Enter') { event.preventDefault(); commit() }
      else if (event.key === 'Escape' && searching) { event.preventDefault(); clear() }
    }
    const searchBody = (): Node => {
      const text = query.trim()
      if (text.length < 3) return h('div', { className: 'weather-panel-note' }, t('panel.typeMore'))
      if (!results || results.query !== text) return h('div', { className: 'weather-panel-note', role: 'status' }, t('panel.searching'))
      if (results.status !== 'ok') return h('div', { className: 'weather-panel-note', role: 'status' }, t('panel.searchOffline').replace('{value}', text))
      if (!shown.length) return h('div', { className: 'weather-panel-note', role: 'status' }, t('panel.noResults').replace('{value}', text))
      return h(React.Fragment, null,
        h('div', { role: 'listbox', 'aria-label': t('panel.add') }, shown.map((suggestion, index) => h('button', {
          key: suggestion.id, type: 'button', role: 'option', 'aria-selected': index === highlight,
          className: `weather-search-row${index === highlight ? ' highlighted' : ''}`,
          onMouseEnter: () => setHighlight(index), onClick: () => choose(suggestion)
        }, h('b', null, suggestion.label), suggestion.detail ? h('span', null, suggestion.detail) : null))),
        h('div', { className: 'weather-search-credit' }, results.attribution || '© OpenStreetMap contributors'))
    }

    const menu = async (place: Place, event: MouseEvent) => {
      const saved = readPlaces(api)
      const index = saved.findIndex(other => samePlace(other, place))
      const isHome = Boolean(home && samePlace(home, place))
      const choice = await api.ui.openMenu([
        // The host's own open-page glyph, the one on the sidebar headers' open button (`--icon-open-in-new`).
        { id: 'page', label: t('menu.openPage'), icon: h('svg', { className: 'weather-svg', width: 14, height: 14, viewBox: '0 0 24 24', 'aria-hidden': true, style: { mask: 'var(--icon-open-in-new) center / contain no-repeat', WebkitMask: 'var(--icon-open-in-new) center / contain no-repeat' } }, h('rect', { width: 24, height: 24, fill: 'currentColor' })) },
        { id: 'home', label: t('menu.setHome'), icon: h(Icon, { shapes: HOME, size: 14 }), enabled: !isHome },
        { type: 'separator' },
        { id: 'up', label: t('menu.moveUp'), icon: h(Icon, { shapes: ARROW_UP, size: 14 }), enabled: index > 0 },
        { id: 'down', label: t('menu.moveDown'), icon: h(Icon, { shapes: ARROW_DOWN, size: 14 }), enabled: index >= 0 && index < saved.length - 1 },
        { id: 'copy', label: t('menu.copy'), icon: h(Icon, { shapes: COPY, size: 14 }) },
        { type: 'separator' },
        { id: 'remove', label: t('menu.remove'), icon: h(Icon, { shapes: TRASH, size: 14 }), danger: true }
      ], { x: event.clientX, y: event.clientY })
      if (choice === 'page') return openWeatherPage(api, place, false)
      if (choice === 'home') { if (index < 0) await addPlace(api, place); return setHome(api, place) }
      if (choice === 'copy') return api.ui.writeClipboardText(`\`\`\`weather\nname: ${place.name}\nlatitude: ${place.latitude}\nlongitude: ${place.longitude}\n\`\`\``).catch(() => {})
      if (choice === 'remove') return removePlace(api, place)
      if ((choice === 'up' || choice === 'down') && index >= 0) {
        const next = [...saved], other = choice === 'up' ? index - 1 : index + 1
        if (other < 0 || other >= next.length) return
        ;[next[index], next[other]] = [next[other], next[index]]
        await savePlaces(api, next)
      }
    }

    const latest = React.useRef({ places, onOpen, menu })
    latest.current = { places, onOpen, menu }
    const actions = React.useMemo<RowActions>(() => ({
      open: (place, event) => latest.current.onOpen(place, event),
      menu: (place, event) => void latest.current.menu(place, event),
      press: (index, event) => { if (event.button === 0 && latest.current.places.length > 1) press.current = { pointer: event.pointerId, from: index, y: event.clientY, moving: false } },
      suppressed: () => suppress.current
    }), [])

    return h('div', { className: 'weather-places' },
      h('div', { className: 'search-field-row weather-panel-add' },
        h('label', { className: 'search-field' },
          h('span', { className: 'search-field-icon', 'aria-hidden': true }, h(Icon, { shapes: SEARCH, size: 14 })),
          h('input', {
            ref: inputRef, className: 'search-field-input', type: 'text', value: query, placeholder: t('panel.add'), 'aria-label': t('panel.add'),
            spellCheck: false, autoComplete: 'off', onChange: (event: Event) => setQuery((event.target as HTMLInputElement).value), onKeyDown: onKey
          }),
          query ? h('button', { type: 'button', className: 'search-field-action', title: t('panel.clear'), 'aria-label': t('panel.clear'), onClick: () => { clear(); inputRef.current?.focus() } }, h(Icon, { shapes: CLOSE, size: 12 })) : null),
        h('button', { type: 'button', className: 'panel-tool-btn weather-add', title: t('panel.add'), 'aria-label': t('panel.add'), onClick: commit },
          h(Icon, { shapes: PLUS, size: 15 }))),
      note ? h('div', { className: 'weather-panel-note', role: 'status' }, note) : null,
      searching ? h('div', { className: 'weather-panel-list' }, searchBody()) : h('div', {
        ref: listRef, className: `weather-panel-list${drag ? ' is-dragging' : ''}`,
        onPointerMove: (event: PointerEvent) => {
          const from = press.current
          if (!from || from.pointer !== event.pointerId) return
          if (!from.moving) {
            if (Math.abs(event.clientY - from.y) < 5) return
            from.moving = true
            listRef.current?.setPointerCapture?.(event.pointerId)
          }
          const next = { from: from.from, ...dropAt(event.clientY) }
          setDrag(current => current && current.from === next.from && current.to === next.to && current.line === next.line ? current : next)
        },
        onPointerUp: (event: PointerEvent) => endDrag(event, true),
        onPointerCancel: (event: PointerEvent) => endDrag(event, false)
      },
        places.length ? places.map((place, index) => h(Row, {
          key: key(place), place, index, dragged: drag?.from === index, actions,
          active: Boolean(active && samePlace(active as Place, place))
        }))
          : h('div', { className: 'weather-panel-note' }, t('panel.empty')),
        drag ? h('div', { className: 'weather-panel-drop', 'aria-hidden': true, style: { top: drag.line - 4 } }) : null))
  }

  return { Places, useActivePlace }
}

export function registerWeatherPanel(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const h = api.React.createElement
  const { t } = context
  const { usePreferences } = createWeatherViews(api, context)
  const { Places, useActivePlace } = createPlaceList(api, context)

  function Panel() {
    usePreferences()
    const home = readHome(api)
    const places = allPlaces(api)
    const active = useActivePlace(home)
    const openHome = (newTab: boolean) => openWeatherPage(api, home ?? places[0] ?? null, newTab)
    return h('div', { className: 'weather-panel' },
      h('div', { className: 'panel-header' },
        h('span', { className: 'panel-header-title' }, t('manifest.name')),
        h('div', { className: 'weather-panel-actions' },
          h('button', {
            type: 'button', className: 'plugin-open-page', title: t('menu.openPage'), 'aria-label': t('menu.openPage'),
            onClick: (event: MouseEvent) => openHome(api.ui.hasModKey(event)),
            onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openHome(true) } }
          }))),
      h(Places, { active, onOpen: (place: Place, event: MouseEvent) => openWeatherPage(api, place, api.ui.hasModKey(event)) }))
  }

  api.registerView('weather.panel', Panel)
}
