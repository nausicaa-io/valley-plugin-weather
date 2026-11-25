/**
 * The Weather page's map: OpenStreetMap tiles read through the backend (`map.tile`), every place as
 * a pin. Dragging pans, + and − (and a trackpad pinch) zoom; the plain wheel is left to the page.
 * Dark appearance dims the same tiles. Credited "© OpenStreetMap contributors".
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import type { Place } from './weather'

export const TILE = 256
const MIN_ZOOM = 1
const MAX_ZOOM = 18

export const MAP_CSS = `
.weather-map { position: relative; overflow: hidden; height: 340px; border: 1px solid var(--border-light); border-radius: var(--radius); background: var(--container-color-alt, var(--container-color)); cursor: grab; touch-action: none; user-select: none; }
.weather-map.is-dragging { cursor: grabbing; }
.weather-map-tile { position: absolute; width: 256px; height: 256px; max-width: none; pointer-events: none; }
.weather-map.is-dark .weather-map-tile { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.6); }
.weather-map-pin { position: absolute; transform: translate(-50%, calc(-100% - 6px)); display: flex; align-items: center; gap: 4px; padding: 3px 8px 3px 4px; border: 1px solid var(--border-medium, var(--border-light)); border-radius: 999px; background: var(--container-color); color: var(--text-color); font: inherit; font-size: var(--small-font-size); white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); cursor: pointer; --weather-mask-bg: var(--container-color); }
.weather-map-pin::after { content: ''; position: absolute; left: 50%; bottom: -6px; width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: var(--text-secondary); border: 2px solid var(--container-color); box-sizing: border-box; }
.weather-map-pin b { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--title-color); }
.weather-map-pin.selected { border-color: var(--accent-color); z-index: 2; }
.weather-map-pin.selected::after { background: var(--accent-color); }
.weather-map-zoom { position: absolute; top: 8px; right: 8px; display: grid; border: 1px solid var(--border-light); border-radius: 6px; overflow: hidden; background: var(--container-color); z-index: 3; }
.weather-map-zoom button { display: grid; place-items: center; width: 28px; height: 28px; border: 0; background: transparent; color: var(--text-color); cursor: pointer; }
.weather-map-zoom button + button { border-top: 1px solid var(--border-light); }
.weather-map-zoom button:hover:not(:disabled) { background: var(--hover-bg); }
.weather-map-zoom button:disabled { opacity: 0.4; cursor: default; }
.weather-map-credit { position: absolute; right: 4px; bottom: 2px; padding: 0 4px; border-radius: 3px; background: var(--container-color); color: var(--text-secondary); font-size: 0.7rem; z-index: 3; }
`

/** Web Mercator: a position as pixels on the world map at one zoom. */
export function project(latitude: number, longitude: number, zoom: number): { x: number; y: number } {
  const size = TILE * 2 ** zoom
  const clamped = Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI / 180
  return { x: (longitude + 180) / 360 * size, y: (1 - Math.log(Math.tan(clamped) + 1 / Math.cos(clamped)) / Math.PI) / 2 * size }
}

/** The view that shows every place inside `width`×`height` with room for the pins; one place sits at zoom 9. */
export function fitView(places: { latitude: number; longitude: number }[], width: number, height: number): { zoom: number; x: number; y: number } {
  if (!places.length) return { zoom: 2, ...project(30, 0, 2) }
  for (let zoom = places.length === 1 ? 9 : 12; zoom >= MIN_ZOOM; zoom--) {
    const points = places.map(place => project(place.latitude, place.longitude, zoom))
    const xs = points.map(point => point.x), ys = points.map(point => point.y)
    const spanX = Math.max(...xs) - Math.min(...xs), spanY = Math.max(...ys) - Math.min(...ys)
    if (spanX <= width - 160 && spanY <= height - 90 || zoom === MIN_ZOOM) {
      return { zoom, x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 + 16 }
    }
  }
  return { zoom: MIN_ZOOM, ...project(30, 0, MIN_ZOOM) }
}

function isDark(doc: Document): boolean {
  const root = doc.documentElement
  const scheme = root.style.colorScheme.trim() || root.getAttribute('data-theme') || ''
  if (scheme === 'dark' || scheme === 'light') return scheme === 'dark'
  return doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches === true
}

export function createWeatherMap(api: ValleyPluginApi, icons: { plus: unknown; minus: unknown }, t: (key: string) => string) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const tiles = api.runtime.getOrCreate('weather.tiles', () => new Map<string, Promise<string>>())
  const loadTile = (z: number, x: number, y: number): Promise<string> => {
    const key = `${z}/${x}/${y}`
    let tile = tiles.get(key)
    if (!tile) {
      tile = api.backend.call<string>('map.tile', { z, x, y }).then(base64 => `data:image/png;base64,${base64}`)
      tile.catch(() => { if (tiles.get(key) === tile) tiles.delete(key) })
      tiles.set(key, tile)
      if (tiles.size > 600) tiles.delete(tiles.keys().next().value!)
    }
    return tile
  }

  function Tile({ z, x, y, left, top }: { z: number; x: number; y: number; left: number; top: number }): Node | null {
    const [src, setSrc] = React.useState('')
    React.useEffect(() => {
      let alive = true
      setSrc('')
      loadTile(z, x, y).then(url => { if (alive) setSrc(url) }, () => {})
      return () => { alive = false }
    }, [z, x, y])
    return src ? h('img', { className: 'weather-map-tile', src, alt: '', draggable: false, style: { left, top } }) : null
  }

  /** The map with one pin per place; `renderPin` draws each pin's content, `onSelect` answers a click on it. */
  function WeatherMap({ places, selected, onSelect, renderPin }: { places: Place[]; selected: Place | null; onSelect: (place: Place) => void; renderPin: (place: Place) => Node }): Node {
    const ref = React.useRef<HTMLDivElement>(null)
    const [size, setSize] = React.useState({ width: 800, height: 340 })
    const [dark, setDark] = React.useState(false)
    const fitKey = places.map(place => `${place.latitude},${place.longitude}`).join('|')
    const [view, setView] = React.useState(() => fitView(places, size.width, size.height))
    React.useLayoutEffect(() => {
      const element = ref.current
      if (!element) return
      const doc = element.ownerDocument, win = doc.defaultView ?? window
      setDark(isDark(doc))
      const measure = () => setSize({ width: element.clientWidth || 800, height: element.clientHeight || 340 })
      measure()
      const Resize = (win as typeof window).ResizeObserver
      const resize = Resize ? new Resize(measure) : null
      resize?.observe(element)
      const Observer = (win as typeof window).MutationObserver ?? MutationObserver
      const observer = new Observer(() => setDark(isDark(doc)))
      observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] })
      // A pinch arrives as a wheel with Ctrl held; only that one is taken from the page.
      let pinched = 0
      const onWheel = (event: WheelEvent) => {
        if (!event.ctrlKey) return
        event.preventDefault()
        pinched += event.deltaY
        if (Math.abs(pinched) < 12) return
        const step = pinched < 0 ? 1 : -1
        pinched = 0
        setView(current => zoomed(current, step))
      }
      element.addEventListener('wheel', onWheel, { passive: false })
      return () => { resize?.disconnect(); observer.disconnect(); element.removeEventListener('wheel', onWheel) }
    }, [])
    React.useEffect(() => { setView(fitView(places, size.width, size.height)) }, [fitKey, size.width > 0 && size.height > 0 ? `${Math.round(size.width / 50)}:${Math.round(size.height / 50)}` : ''])
    const drag = React.useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
    const [dragging, setDragging] = React.useState(false)
    const count = 2 ** view.zoom
    const world = TILE * count
    const tileNodes: Node[] = []
    const left0 = view.x - size.width / 2, top0 = view.y - size.height / 2
    for (let ty = Math.floor(top0 / TILE); ty <= Math.floor((top0 + size.height) / TILE); ty++) {
      if (ty < 0 || ty >= count) continue
      for (let tx = Math.floor(left0 / TILE); tx <= Math.floor((left0 + size.width) / TILE); tx++) {
        const x = ((tx % count) + count) % count
        tileNodes.push(h(Tile, { key: `${view.zoom}/${tx}/${ty}`, z: view.zoom, x, y: ty, left: Math.round(tx * TILE - left0), top: Math.round(ty * TILE - top0) }))
      }
    }
    const pins = places.map(place => {
      const point = project(place.latitude, place.longitude, view.zoom)
      let dx = point.x - left0
      dx -= Math.round((dx - size.width / 2) / world) * world
      const isSelected = Boolean(selected && Math.abs(selected.latitude - place.latitude) < 1e-6 && Math.abs(selected.longitude - place.longitude) < 1e-6)
      return h('button', {
        key: `${place.latitude},${place.longitude}`, type: 'button', className: `weather-map-pin${isSelected ? ' selected' : ''}`,
        style: { left: Math.round(dx), top: Math.round(point.y - top0) }, title: place.name,
        onClick: () => { if (!drag.current?.moved) onSelect(place) }
      }, renderPin(place))
    })
    return h('div', {
      ref, className: `weather-map${dark ? ' is-dark' : ''}${dragging ? ' is-dragging' : ''}`, role: 'group', 'aria-label': t('page.map'),
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0 || (event.target as Element).closest('button')) return
        drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
        ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
        setDragging(true)
      },
      onPointerMove: (event: PointerEvent) => {
        const from = drag.current
        if (!from || from.pointer !== event.pointerId) return
        const dx = event.clientX - from.x, dy = event.clientY - from.y
        drag.current = { ...from, x: event.clientX, y: event.clientY, moved: from.moved || Math.abs(dx) + Math.abs(dy) > 2 }
        setView(current => ({ ...current, x: current.x - dx, y: Math.max(0, Math.min(TILE * 2 ** current.zoom, current.y - dy)) }))
      },
      onPointerUp: () => { setDragging(false); setTimeout(() => { drag.current = null }, 0) },
      onPointerCancel: () => { drag.current = null; setDragging(false) }
    },
    ...tileNodes,
    ...pins,
    h('div', { className: 'weather-map-zoom' },
      h('button', { type: 'button', disabled: view.zoom >= MAX_ZOOM, title: t('page.zoomIn'), 'aria-label': t('page.zoomIn'), onClick: () => setView(current => zoomed(current, 1)) }, icons.plus as Node),
      h('button', { type: 'button', disabled: view.zoom <= MIN_ZOOM, title: t('page.zoomOut'), 'aria-label': t('page.zoomOut'), onClick: () => setView(current => zoomed(current, -1)) }, icons.minus as Node)),
    h('span', { className: 'weather-map-credit' }, '© OpenStreetMap contributors'))
  }

  return { WeatherMap }
}

/** The view one zoom level in (1) or out (-1), keeping its middle where it is. */
export function zoomed(view: { zoom: number; x: number; y: number }, step: 1 | -1) {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom + step))
  const scale = 2 ** (zoom - view.zoom)
  return { zoom, x: view.x * scale, y: view.y * scale }
}
