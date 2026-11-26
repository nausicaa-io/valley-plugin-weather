/**
 * The Weather page's map: OpenStreetMap tiles read through the backend (`map.tile`), every place as
 * a pin, and a weather layer drawn from Open-Meteo: temperature, precipitation, wind or cloud cover
 * on a grid over the shown area (`weather.grid`, one request for every grid point), now and for each
 * of the next 24 hours, shaded and labelled by the plugin; a time slider and Play step through the hours. Dragging pans, + and − (and a trackpad pinch) zoom; the plain
 * wheel is left to the page. Dark appearance dims the same tiles. Credited "© OpenStreetMap contributors"
 * and "Weather data by Open-Meteo.com".
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { GRID_COLUMNS, GRID_ROWS, temperature, wind, type GridData, type GridPoint, type Place, type UnitChoice } from './weather'

export type MapLayer = 'temperature' | 'precipitation' | 'wind' | 'cloud'
export const MAP_LAYERS: MapLayer[] = ['temperature', 'precipitation', 'wind', 'cloud']

export const TILE = 256
const MIN_ZOOM = 1
const MAX_ZOOM = 18

export const MAP_CSS = `
.weather-map { position: relative; overflow: hidden; height: 420px; border: 1px solid var(--border-light); border-radius: var(--radius); background: var(--container-color-alt, var(--container-color)); cursor: grab; touch-action: none; user-select: none; }
.weather-map.is-dragging { cursor: grabbing; }
.weather-map-tile { position: absolute; width: 256px; height: 256px; max-width: none; pointer-events: none; }
.weather-map.is-dark .weather-map-tile { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.6); }
.weather-map-pin { position: absolute; transform: translate(-50%, calc(-100% - 6px)); display: flex; align-items: center; gap: 4px; padding: 3px 8px 3px 4px; border: 1px solid var(--border-medium, var(--border-light)); border-radius: 999px; background: var(--container-color); color: var(--text-color); font: inherit; font-size: var(--small-font-size); white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); cursor: pointer; --weather-mask-bg: var(--container-color); }
.weather-map-pin::after { content: ''; position: absolute; left: 50%; bottom: -6px; width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: var(--text-secondary); border: 2px solid var(--container-color); box-sizing: border-box; }
.weather-map-pin b { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--title-color); }
.weather-map-pin.selected { border-color: var(--accent-color); z-index: 2; }
.weather-map-pin.selected::after { background: var(--accent-color); }
.weather-map-pins, .weather-map-center { position: absolute; top: 108px; right: 8px; z-index: 3; display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 1px solid var(--border-light); border-radius: 6px; background: var(--container-color); color: var(--text-secondary); cursor: pointer; }
.weather-map-center { top: 72px; }
.weather-map-pins:hover, .weather-map-center:hover:not(:disabled) { background: var(--hover-bg); color: var(--text-color); }
.weather-map-pins.on { color: var(--accent-color); }
.weather-map-center:disabled { opacity: 0.4; cursor: default; }
.weather-map-pins:focus-visible, .weather-map-center:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 1px; }
.weather-map-zoom { position: absolute; top: 8px; right: 8px; display: grid; border: 1px solid var(--border-light); border-radius: 6px; overflow: hidden; background: var(--container-color); z-index: 3; }
.weather-map-zoom button { display: grid; place-items: center; width: 28px; height: 28px; border: 0; background: transparent; color: var(--text-color); cursor: pointer; }
.weather-map-zoom button + button { border-top: 1px solid var(--border-light); }
.weather-map-zoom button:hover:not(:disabled) { background: var(--hover-bg); }
.weather-map-zoom button:disabled { opacity: 0.4; cursor: default; }
.weather-map-layer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.weather-map-pin { z-index: 2; }
.weather-map-legend { position: absolute; left: 8px; bottom: 8px; display: grid; gap: 3px; min-width: 150px; padding: 6px 8px; border-radius: 6px; background: var(--container-color); color: var(--text-secondary); font-size: 0.7rem; font-variant-numeric: tabular-nums; z-index: 3; }
.weather-map-legend i { display: block; height: 6px; border-radius: 3px; }
.weather-map-legend span { display: flex; justify-content: space-between; gap: 8px; }
.weather-map-status { position: absolute; left: 50%; top: 8px; transform: translateX(-50%); padding: 2px 8px; border-radius: 999px; background: var(--container-color); color: var(--text-secondary); font-size: 0.7rem; z-index: 3; }
/* The time controls follow Valley's embedded audio player: one bordered bar, a small icon button, the shared 2px media slider with its round thumb, and the times beside it. */
.weather-map-time { display: flex; align-items: center; gap: var(--space-1, 4px); margin-top: 8px; padding: 6px 8px; background: var(--pane-bg, var(--background-color)); border: 1px solid var(--border-light); border-radius: var(--space-compact, 3px); }
.weather-map-play { display: grid; place-items: center; flex: none; width: var(--shell-control-small, 24px); height: var(--shell-control-small, 24px); padding: 0; border: 0; border-radius: 2px; background: transparent; color: var(--icon-color, var(--text-secondary)); cursor: pointer; transition: background 0.12s ease, color 0.12s ease; }
.weather-map-play:hover { background: var(--container-color-light, var(--hover-bg)); color: var(--icon-color-active, var(--text-color)); }
.weather-map-play:focus-visible, .weather-map-slider:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 1px; }
.weather-map-at, .weather-map-end { flex: none; color: var(--text-tertiary, var(--text-secondary)); font-size: var(--smaller-font-size, 0.75rem); font-variant-numeric: tabular-nums; white-space: nowrap; }
.weather-map-at { min-width: 6.5em; color: var(--text-secondary); }
.weather-map-end { min-width: 4em; text-align: right; }
.weather-map-slider { --slider-fill: 0%; --slider-color: var(--accent-color); --slider-track-color: var(--container-color-light, var(--border-light)); flex: 1; min-width: 0; margin: 0 6px; -webkit-appearance: none; appearance: none; height: var(--slider-height, 14px); background: transparent; cursor: pointer; }
.weather-map-slider::-webkit-slider-runnable-track { height: var(--slider-height, 14px); background-image: linear-gradient(var(--slider-color), var(--slider-color)), linear-gradient(var(--slider-track-color), var(--slider-track-color)); background-size: var(--slider-fill) var(--slider-track-size, 2px), 100% var(--slider-track-size, 2px); background-position: left center, left center; background-repeat: no-repeat; }
.weather-map-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: var(--slider-thumb-size, 10px); height: var(--slider-thumb-size, 10px); border-radius: 50%; background: var(--slider-color); margin-top: 2px; }
/* While a weather layer is shown the map underneath turns grey and quiet, so the layer's colours carry the picture. */
.weather-map.has-layer .weather-map-tile { filter: grayscale(1) contrast(0.85) brightness(1.04); opacity: 0.8; }
.weather-map.is-dark.has-layer .weather-map-tile { filter: invert(1) hue-rotate(180deg) grayscale(1) brightness(0.62) contrast(0.95); opacity: 1; }
.weather-map.has-layer { background: var(--container-color-alt, var(--container-color)); }
.weather-map-credit { position: absolute; right: 4px; bottom: 2px; padding: 0 4px; border-radius: 3px; background: var(--container-color); color: var(--text-secondary); font-size: 0.7rem; z-index: 3; }
`

/** Colour stops of each layer, in the layer's metric value (°C, mm per hour, km/h, %); alpha 0 leaves the map clear. */
const SCALES: Record<MapLayer, [number, [number, number, number, number]][]> = {
  temperature: [[-20, [120, 60, 170, 0.55]], [-10, [60, 80, 200, 0.55]], [-5, [50, 130, 220, 0.55]], [0, [40, 170, 210, 0.55]], [5, [40, 180, 140, 0.55]], [10, [120, 200, 80, 0.55]], [15, [230, 210, 60, 0.55]], [20, [245, 150, 50, 0.58]], [28, [225, 70, 50, 0.6]], [38, [160, 30, 60, 0.62]]],
  precipitation: [[0, [90, 160, 255, 0]], [0.05, [90, 160, 255, 0]], [0.2, [90, 160, 255, 0.3]], [1, [50, 120, 230, 0.5]], [3, [30, 80, 200, 0.62]], [8, [110, 50, 190, 0.7]], [20, [200, 40, 160, 0.75]]],
  wind: [[0, [255, 230, 120, 0]], [10, [255, 230, 120, 0.12]], [20, [255, 210, 90, 0.3]], [35, [253, 150, 60, 0.45]], [55, [230, 70, 40, 0.55]], [80, [170, 20, 60, 0.62]]],
  cloud: [[0, [235, 238, 245, 0]], [25, [235, 238, 245, 0.08]], [60, [225, 228, 236, 0.22]], [90, [215, 218, 228, 0.36]], [100, [205, 208, 220, 0.42]]]
}

/** The layer colour of one value, interpolated between the stops. */
export function layerColor(layer: MapLayer, value: number): [number, number, number, number] {
  const stops = SCALES[layer]
  if (value <= stops[0][0]) return stops[0][1]
  for (let index = 1; index < stops.length; index++) {
    const [to, colour] = stops[index], [from, previous] = stops[index - 1]
    if (value <= to) {
      const share = (value - from) / (to - from)
      return previous.map((part, channel) => part + (colour[channel] - part) * share) as [number, number, number, number]
    }
  }
  return stops[stops.length - 1][1]
}

const layerValue = (layer: MapLayer, point: GridPoint, frame: number): number | null => (layer === 'temperature' ? point.temperature : layer === 'precipitation' ? point.precipitation : layer === 'wind' ? point.wind : point.cloud)[frame] ?? null

/** A grid step in degrees from a round series, at least `span`, so panning a little asks the same grid again. */
export function gridStep(span: number): number {
  return [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 15, 20, 30, 45, 60, 90].find(step => step >= span) ?? 90
}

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

/** The view the map opens on: the place in the middle at a regional zoom (`CENTER_ZOOM`). */
export const CENTER_ZOOM = 8
export function centerView(place: { latitude: number; longitude: number }): { zoom: number; x: number; y: number } {
  return { zoom: CENTER_ZOOM, ...project(place.latitude, place.longitude, CENTER_ZOOM) }
}

/** Web Mercator back: world pixels at one zoom as a position. */
export function unproject(x: number, y: number, zoom: number): { latitude: number; longitude: number } {
  const size = TILE * 2 ** zoom
  return { longitude: x / size * 360 - 180, latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI }
}

/** The grid bounds for a view: the shown area grown to round steps (so small pans reuse a grid), at most the world's latitudes. */
export function gridBounds(view: { zoom: number; x: number; y: number }, width: number, height: number): { south: number; west: number; north: number; east: number } {
  const north = unproject(view.x, Math.max(0, view.y - height / 2), view.zoom).latitude
  const south = unproject(view.x, Math.min(TILE * 2 ** view.zoom, view.y + height / 2), view.zoom).latitude
  const west = unproject(view.x - width / 2, view.y, view.zoom).longitude
  const east = unproject(view.x + width / 2, view.y, view.zoom).longitude
  const lonStep = gridStep((east - west) / (GRID_COLUMNS - 1)), latStep = gridStep((north - south) / (GRID_ROWS - 1))
  const snappedWest = Math.floor(west / lonStep) * lonStep
  let snappedNorth = Math.ceil(north / latStep) * latStep
  snappedNorth = Math.min(snappedNorth, 85)
  const snappedSouth = Math.max(-85, snappedNorth - latStep * GRID_ROWS)
  return { south: snappedSouth, west: snappedWest, north: snappedNorth, east: snappedWest + lonStep * GRID_COLUMNS }
}

function isDark(doc: Document): boolean {
  const root = doc.documentElement
  const scheme = root.style.colorScheme.trim() || root.getAttribute('data-theme') || ''
  if (scheme === 'dark' || scheme === 'light') return scheme === 'dark'
  return doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches === true
}

export function createWeatherMap(api: ValleyPluginApi, icons: { plus: unknown; minus: unknown; play: unknown; pause: unknown; pin: unknown; target: unknown }, t: (key: string) => string) {
  // Whether the saved places are drawn on the map, kept while the app runs.
  const pinChoice = api.runtime.getOrCreate('weather.pins', () => ({ shown: true }))
  const grids = api.runtime.getOrCreate('weather.grids2', () => new Map<string, Promise<GridData>>())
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

  // A tile that failed (a dropped connection, a busy server) is asked again after 1, 3 and 8 seconds instead of staying blank.
  const RETRIES = [1000, 3000, 8000]
  function Tile({ z, x, y, left, top }: { z: number; x: number; y: number; left: number; top: number }): Node | null {
    const [src, setSrc] = React.useState('')
    React.useEffect(() => {
      let alive = true, attempt = 0, timer = 0
      setSrc('')
      const load = () => loadTile(z, x, y).then(url => { if (alive) setSrc(url) }, () => {
        if (!alive || attempt >= RETRIES.length) return
        timer = window.setTimeout(load, RETRIES[attempt++])
      })
      load()
      return () => { alive = false; window.clearTimeout(timer) }
    }, [z, x, y])
    return src ? h('img', { className: 'weather-map-tile', src, alt: '', draggable: false, style: { left, top } }) : null
  }

  type Bounds = { south: number; west: number; north: number; east: number }
  const loadGrid = (bounds: Bounds): Promise<GridData> => {
    const key = `${bounds.south.toFixed(3)},${bounds.west.toFixed(3)},${bounds.north.toFixed(3)},${bounds.east.toFixed(3)}`
    let grid = grids.get(key)
    if (!grid) {
      grid = api.backend.call<GridData>('weather.grid', bounds)
      grid.catch(() => { if (grids.get(key) === grid) grids.delete(key) })
      grids.set(key, grid)
      setTimeout(() => { if (grids.get(key) === grid) grids.delete(key) }, 15 * 60_000)
      if (grids.size > 40) grids.delete(grids.keys().next().value!)
    }
    return grid
  }

  /** The legend of a layer: its colour ramp and the values at both ends in the shown units. */
  function Legend({ layer, units }: { layer: MapLayer; units: UnitChoice }): Node {
    const stops = SCALES[layer]
    const css = (value: number) => { const [r, g, b, a] = layerColor(layer, value); return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.max(a, 0.35)})` }
    const ramp = `linear-gradient(to right, ${stops.map(([value], index) => `${css(value)} ${index / (stops.length - 1) * 100}%`).join(', ')})`
    const first = stops[0][0], last = stops[stops.length - 1][0]
    const label = (value: number) => layer === 'temperature' ? temperature(value, units.temperature) : layer === 'wind' ? wind(value, units.wind) : layer === 'precipitation' ? `${value} mm/h` : `${value} %`
    return h('div', { className: 'weather-map-legend', 'aria-hidden': true },
      h('i', { style: { background: ramp } }),
      h('span', null, h('span', null, label(first)), h('span', null, label(last))))
  }

  /** The map with one pin per place, opened on `selected` (or on every place when none is); `renderPin` draws each pin's content, `onSelect` answers a click on it. `layer` adds the Open-Meteo weather layer. */
  function WeatherMap({ places, selected, onSelect, renderPin, layer = null, units, language = 'en', format = '24h' }: { places: Place[]; selected: Place | null; onSelect: (place: Place) => void; renderPin: (place: Place) => Node; layer?: MapLayer | null; units?: UnitChoice; language?: string; format?: '24h' | '12h' }): Node {
    const ref = React.useRef<HTMLDivElement>(null)
    const [size, setSize] = React.useState({ width: 800, height: 340 })
    const [dark, setDark] = React.useState(false)
    const fitKey = places.map(place => `${place.latitude},${place.longitude}`).join('|')
    const centerKey = selected ? `${selected.latitude},${selected.longitude}` : ''
    const home = () => selected ? centerView(selected) : fitView(places, size.width, size.height)
    const [view, setView] = React.useState(home)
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
    // A new place (another tab, a pin click) opens the map on it; without one the view fits every place to the measured size.
    React.useEffect(() => { setView(home()) }, [centerKey, centerKey ? '' : fitKey, centerKey ? '' : `${Math.round(size.width / 50)}:${Math.round(size.height / 50)}`])
    const centered = selected ? (() => { const at = centerView(selected), scale = 2 ** (view.zoom - at.zoom); return view.zoom === at.zoom && Math.abs(view.x - at.x * scale) < 1 && Math.abs(view.y - at.y * scale) < 1 })() : true
    const drag = React.useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
    const [dragging, setDragging] = React.useState(false)
    const [pinsShown, setPinsShown] = React.useState(pinChoice.shown)
    const canvas = React.useRef<HTMLCanvasElement>(null)
    const [grid, setGrid] = React.useState<{ bounds: Bounds; data: GridData } | null>(null)
    const [gridState, setGridState] = React.useState<'idle' | 'loading' | 'error'>('idle')
    const [frame, setFrame] = React.useState(0)
    const [playing, setPlaying] = React.useState(false)
    const frames = grid?.data.times.length ?? 0
    const bounds = gridBounds(view, size.width, size.height)
    const boundsKey = `${bounds.south},${bounds.west},${bounds.north},${bounds.east}`
    // The grid is asked once the view rests (not on every drag step), and only while a layer is on.
    React.useEffect(() => {
      if (!layer || dragging) return
      let alive = true
      const timer = setTimeout(() => {
        setGridState('loading')
        loadGrid(bounds).then(data => { if (alive) { setGrid({ bounds, data }); setGridState('idle') } }, () => { if (alive) setGridState('error') })
      }, 250)
      return () => { alive = false; clearTimeout(timer) }
    }, [layer, boundsKey, dragging])
    // Play steps through the hours and starts over; it stops with the layer or the page.
    React.useEffect(() => {
      if (!playing || frames < 2) return
      const win = ref.current?.ownerDocument.defaultView ?? window
      const timer = win.setInterval(() => setFrame(current => (current + 1) % frames), 700)
      return () => win.clearInterval(timer)
    }, [playing, frames])
    React.useEffect(() => { if (frame >= frames && frames) setFrame(0) }, [frames])
    React.useEffect(() => { if (!layer) setPlaying(false) }, [layer])
    React.useLayoutEffect(() => {
      const element = canvas.current
      if (!element) return
      const ratio = element.ownerDocument.defaultView?.devicePixelRatio ?? 1
      element.width = Math.round(size.width * ratio)
      element.height = Math.round(size.height * ratio)
      const context = element.getContext?.('2d')
      if (!context) return
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, size.width, size.height)
      if (!layer || !grid) return
      const shown = Math.min(frame, grid.data.times.length - 1)
      const left0 = view.x - size.width / 2, top0 = view.y - size.height / 2
      const { north, south, west, east } = grid.bounds
      const rowLatitude = (row: number) => north - (row + 0.5) * (north - south) / GRID_ROWS
      const positions = grid.data.points.map((_, index) => {
        const row = Math.floor(index / GRID_COLUMNS), column = index % GRID_COLUMNS
        const point = project(rowLatitude(row), west + (column + 0.5) * (east - west) / GRID_COLUMNS, view.zoom)
        return { x: point.x - left0, y: point.y - top0 }
      })
      // The colours: the grid rows are even in latitude but the map is Mercator, so the shade is resampled into rows even on screen
      // (each blending the two grid rows around its latitude) and then stretched with smoothing over the grid's whole area.
      const topLeft = project(north, west, view.zoom), bottomRight = project(south, east, view.zoom)
      const shadeRows = 96
      const shade = element.ownerDocument.createElement('canvas')
      shade.width = GRID_COLUMNS
      shade.height = shadeRows
      const small = shade.getContext('2d')
      if (!small) return
      const image = small.createImageData(GRID_COLUMNS, shadeRows)
      const colour = (row: number, column: number) => {
        const value = layerValue(layer, grid.data.points[row * GRID_COLUMNS + column], shown)
        return value === null ? [0, 0, 0, 0] : layerColor(layer, value)
      }
      for (let line = 0; line < shadeRows; line++) {
        const latitude = unproject(topLeft.x, topLeft.y + (line + 0.5) / shadeRows * (bottomRight.y - topLeft.y), view.zoom).latitude
        const exact = Math.max(0, Math.min(GRID_ROWS - 1, (north - latitude) / (north - south) * GRID_ROWS - 0.5))
        const upper = Math.floor(exact), lower = Math.min(GRID_ROWS - 1, upper + 1), share = exact - upper
        for (let column = 0; column < GRID_COLUMNS; column++) {
          const a = colour(upper, column), b = colour(lower, column)
          const mixed = a.map((part, channel) => part + (b[channel] - part) * share)
          image.data.set([mixed[0], mixed[1], mixed[2], Math.round(mixed[3] * 255)], (line * GRID_COLUMNS + column) * 4)
        }
      }
      small.putImageData(image, 0, 0)
      const cellWidth = (positions[GRID_COLUMNS - 1].x - positions[0].x) / (GRID_COLUMNS - 1)
      const cellHeight = (positions[positions.length - 1].y - positions[0].y) / (GRID_ROWS - 1)
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(shade, topLeft.x - left0, topLeft.y - top0, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y)
      if (!units) return
      // The values: only where a whole label fits, clear of the edges, the zoom buttons and the legend; thinned out when cells are small.
      const step = cellWidth >= 44 && cellHeight >= 30 ? 1 : 2
      context.font = '600 11px system-ui, -apple-system, sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.lineJoin = 'round'
      const halo = dark ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.85)', ink = dark ? '#f2f2f2' : '#1d1d1f'
      grid.data.points.forEach((point, index) => {
        const row = Math.floor(index / GRID_COLUMNS), column = index % GRID_COLUMNS
        if (row % step || column % step) return
        const value = layerValue(layer, point, shown), at = positions[index]
        if (value === null || at.x < 22 || at.x > size.width - 22 || at.y < 14 || at.y > size.height - 14) return
        if (at.x > size.width - 52 && at.y < 152) return
        if (at.x < 190 && at.y > size.height - 64) return
        if (layer === 'precipitation' && value < 0.1) return
        if (layer === 'cloud' && value < 5) return
        const text = layer === 'temperature' ? temperature(value, units.temperature) : layer === 'wind' ? wind(value, units.wind).replace(/\s.*$/, '') : layer === 'precipitation' ? value.toFixed(1) : `${Math.round(value)}%`
        context.lineWidth = 3
        context.strokeStyle = halo
        context.fillStyle = ink
        const direction = point.windDirection[shown]
        if (layer === 'wind' && direction !== null && direction !== undefined) {
          // The arrow points where the wind blows to, like the sidebar's.
          context.save()
          context.translate(at.x - 12, at.y)
          context.rotate(direction * Math.PI / 180)
          context.beginPath()
          context.moveTo(0, -6); context.lineTo(0, 6); context.moveTo(-3.5, 2.5); context.lineTo(0, 6); context.lineTo(3.5, 2.5)
          context.stroke()
          context.strokeStyle = ink
          context.lineWidth = 1.5
          context.stroke()
          context.restore()
          context.lineWidth = 3
          context.strokeStyle = halo
          context.textAlign = 'left'
          context.strokeText(text, at.x - 3, at.y)
          context.fillText(text, at.x - 3, at.y)
          context.textAlign = 'center'
          return
        }
        context.strokeText(text, at.x, at.y)
        context.fillText(text, at.x, at.y)
      })
    }, [layer, grid, frame, view.x, view.y, view.zoom, size.width, size.height, dark, units?.temperature, units?.wind])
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
    const timeLabel = (ms: number, index: number) => {
      if (!index) return t('now')
      const date = new Date(ms), today = new Date()
      const clock = date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hourCycle: format === '12h' ? 'h12' : 'h23' })
      return date.toDateString() === today.toDateString() ? clock : `${date.toLocaleDateString(language, { weekday: 'short' })} ${clock}`
    }
    const shownFrame = Math.min(frame, Math.max(0, frames - 1))
    const timeRow = layer && grid && frames > 1 ? h('div', { className: 'weather-map-time' },
      h('button', {
        type: 'button', className: 'weather-map-play', 'aria-pressed': playing, title: playing ? t('page.pause') : t('page.play'), 'aria-label': playing ? t('page.pause') : t('page.play'),
        onClick: () => { if (!playing && shownFrame >= frames - 1) setFrame(0); setPlaying(!playing) }
      }, (playing ? icons.pause : icons.play) as Node),
      h('span', { className: 'weather-map-at weather-map-when' }, timeLabel(grid.data.times[shownFrame], shownFrame)),
      h('input', {
        type: 'range', className: 'weather-map-slider', min: 0, max: frames - 1, step: 1, value: shownFrame, 'aria-label': t('page.forecastTime'),
        'aria-valuetext': timeLabel(grid.data.times[shownFrame], shownFrame), style: { '--slider-fill': `${shownFrame / (frames - 1) * 100}%` },
        onChange: (event: Event) => { setPlaying(false); setFrame(Number((event.target as HTMLInputElement).value)) }
      }),
      h('span', { className: 'weather-map-end' }, `+${frames - 1} h`)) : null
    return h(React.Fragment, null, h('div', {
      ref, className: `weather-map${dark ? ' is-dark' : ''}${layer ? ' has-layer' : ''}${dragging ? ' is-dragging' : ''}`, role: 'group', 'aria-label': t('page.map'),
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
    layer ? h('canvas', { ref: canvas, className: 'weather-map-layer', 'aria-hidden': true }) : null,
    ...(pinsShown ? pins : []),
    h('button', {
      type: 'button', className: 'weather-map-center', disabled: !selected || centered,
      title: t('page.recenter'), 'aria-label': t('page.recenter'),
      onClick: () => setView(home())
    }, icons.target as Node),
    places.length ? h('button', {
      type: 'button', className: `weather-map-pins${pinsShown ? ' on' : ''}`, 'aria-pressed': pinsShown,
      title: pinsShown ? t('page.hidePlaces') : t('page.showPlaces'), 'aria-label': pinsShown ? t('page.hidePlaces') : t('page.showPlaces'),
      onClick: () => { pinChoice.shown = !pinsShown; setPinsShown(!pinsShown) }
    }, icons.pin as Node) : null,
    layer && units ? h(Legend, { layer, units }) : null,
    layer && gridState === 'error' ? h('span', { className: 'weather-map-status', role: 'status' }, t('serviceError')) : null,
    h('div', { className: 'weather-map-zoom' },
      h('button', { type: 'button', disabled: view.zoom >= MAX_ZOOM, title: t('page.zoomIn'), 'aria-label': t('page.zoomIn'), onClick: () => setView(current => zoomed(current, 1)) }, icons.plus as Node),
      h('button', { type: 'button', disabled: view.zoom <= MIN_ZOOM, title: t('page.zoomOut'), 'aria-label': t('page.zoomOut'), onClick: () => setView(current => zoomed(current, -1)) }, icons.minus as Node)),
    h('span', { className: 'weather-map-credit' }, layer ? `${t('attribution')} · © OpenStreetMap contributors` : '© OpenStreetMap contributors')), timeRow)
  }

  return { WeatherMap }
}

/** The view one zoom level in (1) or out (-1), keeping its middle where it is. */
export function zoomed(view: { zoom: number; x: number; y: number }, step: 1 | -1) {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom + step))
  const scale = 2 ** (zoom - view.zoom)
  return { zoom, x: view.x * scale, y: view.y * scale }
}
