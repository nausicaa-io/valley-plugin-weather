/**
 * The Weather page's map: OpenStreetMap tiles read through the backend (`map.tile`), every place as a pin, and a weather
 * layer drawn from Open-Meteo: temperature, precipitation, wind or cloud cover on a grid over the shown area
 * (`weather.grid`, one request for every grid point), now and for each of the next 24 hours, shaded and labelled by the
 * plugin (`src/layer.ts`); a time slider and Play step through the hours. Dragging pans, + and − (and a trackpad pinch)
 * zoom; the plain wheel is left to the page. Dark appearance dims the same tiles. Credited "© OpenStreetMap contributors"
 * and "Weather data by Open-Meteo.com".
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { centerView, gridBounds, layerColor, layerLabels, MAX_ZOOM, MIN_ZOOM, project, SCALES, SHADE_ROWS, shadeLayer, TILE, zoomed, type Bounds, type MapLayer, type Shade } from './layer'
import { GRID_COLUMNS, temperature, unpackGrid, wind, type Grid, type GridData, type Place, type UnitChoice } from './weather'

export const MAP_CSS = `
.weather-map { position: relative; overflow: hidden; height: 420px; border: 1px solid var(--border-light); border-radius: var(--radius); background: var(--container-color-alt, var(--container-color)); cursor: grab; touch-action: none; user-select: none; }
.weather-map.is-dragging { cursor: grabbing; }
.weather-map-tiles { position: absolute; left: 0; top: 0; pointer-events: none; }
.weather-map-tile { position: absolute; width: 256px; height: 256px; max-width: none; pointer-events: none; }
.weather-map.is-dark .weather-map-tile { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.6); }
.weather-map-pin { position: absolute; z-index: 2; transform: translate(-50%, calc(-100% - 6px)); display: flex; align-items: center; gap: 4px; padding: 3px 8px 3px 4px; border: 1px solid var(--border-medium, var(--border-light)); border-radius: 999px; background: var(--container-color); color: var(--text-color); font: inherit; font-size: var(--small-font-size); white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); cursor: pointer; --weather-mask-bg: var(--container-color); }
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
.weather-map-credit { position: absolute; right: 4px; bottom: 2px; padding: 0 4px; border-radius: 3px; background: var(--container-color); color: var(--text-secondary); font-size: 0.7rem; z-index: 3; }
`

function isDark(doc: Document): boolean {
  const root = doc.documentElement
  const scheme = root.style.colorScheme.trim() || root.getAttribute('data-theme') || ''
  if (scheme === 'dark' || scheme === 'light') return scheme === 'dark'
  return doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches === true
}

/** The legend's ends in the shown units. */
const legendLabel = (layer: MapLayer, value: number, units: UnitChoice) => layer === 'temperature' ? temperature(value, units.temperature) : layer === 'wind' ? wind(value, units.wind) : layer === 'precipitation' ? `${value} mm/h` : `${value} %`

export function createWeatherMap(api: ValleyPluginApi, icons: { plus: unknown; minus: unknown; play: unknown; pause: unknown; pin: unknown; target: unknown }, t: (key: string) => string) {
  // Whether the saved places are drawn on the map, kept while the app runs.
  const pinChoice = api.runtime.getOrCreate('weather.pins', () => ({ shown: true }))
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>

  // Tiles as data URLs, the last used ~8 MB kept while the app runs (a 1100×420 map shows about 15 tiles).
  const tiles = api.runtime.getOrCreate('weather.tiles', () => ({ urls: new Map<string, Promise<string>>(), sizes: new Map<string, number>(), bytes: 0 }))
  const MAX_TILE_BYTES = 8 * 1024 * 1024
  const loadTile = (z: number, x: number, y: number): Promise<string> => {
    const key = `${z}/${x}/${y}`
    let tile = tiles.urls.get(key)
    if (tile) { tiles.urls.delete(key); tiles.urls.set(key, tile); return tile }
    tile = api.backend.call<string>('map.tile', { z, x, y }).then(base64 => {
      const url = `data:image/png;base64,${base64}`
      if (tiles.urls.get(key) === tile) {
        tiles.sizes.set(key, url.length)
        tiles.bytes += url.length
        while (tiles.bytes > MAX_TILE_BYTES && tiles.urls.size > 1) {
          const oldest = tiles.urls.keys().next().value!
          tiles.urls.delete(oldest)
          tiles.bytes -= tiles.sizes.get(oldest) ?? 0
          tiles.sizes.delete(oldest)
        }
      }
      return url
    })
    tile.catch(() => { if (tiles.urls.get(key) === tile) tiles.urls.delete(key) })
    tiles.urls.set(key, tile)
    return tile
  }

  // A tile that failed (a dropped connection, a busy server) is asked again after 1, 3 and 8 seconds instead of staying blank.
  const RETRIES = [1000, 3000, 8000]
  /** One tile at its place inside the tile layer; it stays put while the map pans, only the layer moves. */
  const Tile = React.memo(function Tile({ z, x, y, left, top }: { z: number; x: number; y: number; left: number; top: number }): Node | null {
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
  })

  // Layer grids by area for 15 minutes, the last 12 areas kept.
  const grids = api.runtime.getOrCreate('weather.grids3', () => new Map<string, { at: number; value: Promise<Grid> }>())
  const loadGrid = (bounds: Bounds): Promise<Grid> => {
    const key = `${bounds.south.toFixed(3)},${bounds.west.toFixed(3)},${bounds.north.toFixed(3)},${bounds.east.toFixed(3)}`
    const hit = grids.get(key)
    if (hit && Date.now() - hit.at < 15 * 60_000) { grids.delete(key); grids.set(key, hit); return hit.value }
    const value = api.backend.call<GridData>('weather.grid', bounds).then(unpackGrid)
    const entry = { at: Date.now(), value }
    value.catch(() => { if (grids.get(key) === entry) grids.delete(key) })
    grids.delete(key)
    grids.set(key, entry)
    while (grids.size > 12) grids.delete(grids.keys().next().value!)
    return value
  }

  /** The legend of a layer: its colour ramp and the values at both ends in the shown units. */
  function Legend({ layer, units }: { layer: MapLayer; units: UnitChoice }): Node {
    const stops = SCALES[layer]
    const css = (value: number) => { const [r, g, b, a] = layerColor(layer, value); return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.max(a, 0.35)})` }
    const ramp = `linear-gradient(to right, ${stops.map(([value], index) => `${css(value)} ${index / (stops.length - 1) * 100}%`).join(', ')})`
    return h('div', { className: 'weather-map-legend', 'aria-hidden': true },
      h('i', { style: { background: ramp } }),
      h('span', null, h('span', null, legendLabel(layer, stops[0][0], units)), h('span', null, legendLabel(layer, stops[stops.length - 1][0], units))))
  }

  /** The map opened on `selected` with one pin per place; `renderPin` draws each pin's content, `onSelect` answers a click on it. `layer` adds the Open-Meteo weather layer. */
  function WeatherMap({ places, selected, onSelect, renderPin, layer = null, units, language = 'en', format = '24h' }: { places: Place[]; selected: Place; onSelect: (place: Place) => void; renderPin: (place: Place) => Node; layer?: MapLayer | null; units?: UnitChoice; language?: string; format?: '24h' | '12h' }): Node {
    const ref = React.useRef<HTMLDivElement>(null)
    const [size, setSize] = React.useState({ width: 800, height: 340 })
    const [dark, setDark] = React.useState(false)
    const centerKey = `${selected.latitude},${selected.longitude}`
    const [view, setView] = React.useState(() => centerView(selected))
    React.useLayoutEffect(() => {
      const element = ref.current
      if (!element) return
      const doc = element.ownerDocument, win = doc.defaultView ?? window
      setDark(isDark(doc))
      const measure = () => setSize(current => {
        const width = element.clientWidth || 800, height = element.clientHeight || 340
        return current.width === width && current.height === height ? current : { width, height }
      })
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
    // Another place (another tab, a pin click) opens the map on it.
    React.useEffect(() => { setView(centerView(selected)) }, [centerKey])
    const centered = (() => { const at = centerView(selected), scale = 2 ** (view.zoom - at.zoom); return view.zoom === at.zoom && Math.abs(view.x - at.x * scale) < 1 && Math.abs(view.y - at.y * scale) < 1 })()
    const drag = React.useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
    const [dragging, setDragging] = React.useState(false)
    const [pinsShown, setPinsShown] = React.useState(pinChoice.shown)
    const canvas = React.useRef<HTMLCanvasElement>(null)
    const [grid, setGrid] = React.useState<{ bounds: Bounds; data: Grid } | null>(null)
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
    // The shading and the labels change with the grid, the hour, the layer, the zoom and the units, never with a pan:
    // a pan only draws them again at the new offset.
    const shown = grid ? Math.min(frame, grid.data.times.length - 1) : 0
    const drawn = React.useMemo(() => {
      if (!layer || !grid) return null
      return { shade: shadeLayer(grid.data, layer, shown, grid.bounds, view.zoom), ...(units ? layerLabels(grid.data, layer, shown, grid.bounds, view.zoom, units) : { labels: [], step: 1 }) }
    }, [layer, grid, shown, view.zoom, units?.temperature, units?.wind])
    const shadeCanvas = React.useRef<HTMLCanvasElement | null>(null)
    const painted = React.useRef<Shade | null>(null)
    React.useLayoutEffect(() => {
      const element = canvas.current
      if (!element) return
      const ratio = element.ownerDocument.defaultView?.devicePixelRatio ?? 1
      const width = Math.round(size.width * ratio), height = Math.round(size.height * ratio)
      // Assigning a canvas size reallocates its bitmap, so it happens only when the size really changes.
      if (element.width !== width) element.width = width
      if (element.height !== height) element.height = height
      const context = element.getContext?.('2d')
      if (!context) return
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, size.width, size.height)
      if (!drawn) return
      const left0 = view.x - size.width / 2, top0 = view.y - size.height / 2
      const { shade } = drawn
      const small = shadeCanvas.current ??= element.ownerDocument.createElement('canvas')
      if (painted.current !== shade) {
        small.width = GRID_COLUMNS
        small.height = SHADE_ROWS
        const smallContext = small.getContext('2d')
        if (!smallContext) return
        const image = smallContext.createImageData(GRID_COLUMNS, SHADE_ROWS)
        image.data.set(shade.pixels)
        smallContext.putImageData(image, 0, 0)
        painted.current = shade
      }
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(small, shade.x - left0, shade.y - top0, shade.width, shade.height)
      if (!units) return
      // The values: only where a whole label fits, clear of the edges, the zoom buttons and the legend.
      context.font = '600 11px system-ui, -apple-system, sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.lineJoin = 'round'
      const halo = dark ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.85)', ink = dark ? '#f2f2f2' : '#1d1d1f'
      for (const label of drawn.labels) {
        const x = label.x - left0, y = label.y - top0
        if (x < 22 || x > size.width - 22 || y < 14 || y > size.height - 14) continue
        if (x > size.width - 52 && y < 152) continue
        if (x < 190 && y > size.height - 64) continue
        context.lineWidth = 3
        context.strokeStyle = halo
        context.fillStyle = ink
        if (label.direction !== null) {
          // The arrow points where the wind blows to, like the sidebar's.
          context.save()
          context.translate(x - 12, y)
          context.rotate(label.direction * Math.PI / 180)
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
          context.strokeText(label.text, x - 3, y)
          context.fillText(label.text, x - 3, y)
          context.textAlign = 'center'
          continue
        }
        context.strokeText(label.text, x, y)
        context.fillText(label.text, x, y)
      }
    }, [drawn, view.x, view.y, size.width, size.height, dark])
    const count = 2 ** view.zoom
    const world = TILE * count
    const left0 = view.x - size.width / 2, top0 = view.y - size.height / 2
    // Tiles sit at whole tile steps from an anchor tile chosen when the zoom changes; the layer that holds them moves with
    // the view, so a pan re-renders no tile. The anchor keeps the offsets small (CSS lengths lose precision past ~33M px).
    const anchor = React.useRef({ zoom: -1, x: 0, y: 0 })
    if (anchor.current.zoom !== view.zoom || Math.abs(left0 / TILE - anchor.current.x) > 4096 || Math.abs(top0 / TILE - anchor.current.y) > 4096) {
      anchor.current = { zoom: view.zoom, x: Math.floor(left0 / TILE), y: Math.floor(top0 / TILE) }
    }
    const { x: ax, y: ay } = anchor.current
    const tileNodes: Node[] = []
    for (let ty = Math.floor(top0 / TILE); ty <= Math.floor((top0 + size.height) / TILE); ty++) {
      if (ty < 0 || ty >= count) continue
      for (let tx = Math.floor(left0 / TILE); tx <= Math.floor((left0 + size.width) / TILE); tx++) {
        const x = ((tx % count) + count) % count
        tileNodes.push(h(Tile, { key: `${view.zoom}/${tx}/${ty}`, z: view.zoom, x, y: ty, left: (tx - ax) * TILE, top: (ty - ay) * TILE }))
      }
    }
    const pins = places.map(place => {
      const point = project(place.latitude, place.longitude, view.zoom)
      let dx = point.x - left0
      dx -= Math.round((dx - size.width / 2) / world) * world
      const isSelected = Math.abs(selected.latitude - place.latitude) < 1e-6 && Math.abs(selected.longitude - place.longitude) < 1e-6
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
    h('div', { className: 'weather-map-tiles', style: { transform: `translate(${Math.round(ax * TILE - left0)}px, ${Math.round(ay * TILE - top0)}px)` } }, ...tileNodes),
    layer ? h('canvas', { ref: canvas, className: 'weather-map-layer', 'aria-hidden': true }) : null,
    ...(pinsShown ? pins : []),
    h('button', {
      type: 'button', className: 'weather-map-center', disabled: centered,
      title: t('page.recenter'), 'aria-label': t('page.recenter'),
      onClick: () => setView(centerView(selected))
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
