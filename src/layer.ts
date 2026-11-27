/**
 * The map's geometry (Web Mercator on 256px OpenStreetMap tiles) and the weather layer drawn over it: colour scales, the
 * grid bounds asked for a view, the shading resampled from the even-latitude grid rows into rows even on screen, and the
 * value labels. Pure functions, so the map component only draws what they return.
 */
import { GRID_COLUMNS, GRID_POINTS, GRID_ROWS, gridValue, temperature, wind, type Grid, type GridSeries, type UnitChoice } from './weather'

export type MapLayer = 'temperature' | 'precipitation' | 'wind' | 'cloud'
export const MAP_LAYERS: MapLayer[] = ['temperature', 'precipitation', 'wind', 'cloud']

export const TILE = 256
export const MIN_ZOOM = 1
export const MAX_ZOOM = 18
/** The zoom the map opens on: the place in the middle at a regional scale. */
export const CENTER_ZOOM = 8
/** Screen rows the layer's shading is resampled into before it is stretched over the grid's area. */
export const SHADE_ROWS = 96

type Rgba = [number, number, number, number]
/** Colour stops of each layer, in the layer's metric value (°C, mm per hour, km/h, %); alpha 0 leaves the map clear. */
export const SCALES: Record<MapLayer, [number, Rgba][]> = {
  temperature: [[-20, [120, 60, 170, 0.55]], [-10, [60, 80, 200, 0.55]], [-5, [50, 130, 220, 0.55]], [0, [40, 170, 210, 0.55]], [5, [40, 180, 140, 0.55]], [10, [120, 200, 80, 0.55]], [15, [230, 210, 60, 0.55]], [20, [245, 150, 50, 0.58]], [28, [225, 70, 50, 0.6]], [38, [160, 30, 60, 0.62]]],
  precipitation: [[0, [90, 160, 255, 0]], [0.05, [90, 160, 255, 0]], [0.2, [90, 160, 255, 0.3]], [1, [50, 120, 230, 0.5]], [3, [30, 80, 200, 0.62]], [8, [110, 50, 190, 0.7]], [20, [200, 40, 160, 0.75]]],
  wind: [[0, [255, 230, 120, 0]], [10, [255, 230, 120, 0.12]], [20, [255, 210, 90, 0.3]], [35, [253, 150, 60, 0.45]], [55, [230, 70, 40, 0.55]], [80, [170, 20, 60, 0.62]]],
  cloud: [[0, [235, 238, 245, 0]], [25, [235, 238, 245, 0.08]], [60, [225, 228, 236, 0.22]], [90, [215, 218, 228, 0.36]], [100, [205, 208, 220, 0.42]]]
}

/** The layer colour of one value, interpolated between the stops. */
export function layerColor(layer: MapLayer, value: number): Rgba {
  const stops = SCALES[layer]
  if (value <= stops[0][0]) return stops[0][1]
  for (let index = 1; index < stops.length; index++) {
    const [to, colour] = stops[index], [from, previous] = stops[index - 1]
    if (value <= to) {
      const share = (value - from) / (to - from)
      return previous.map((part, channel) => part + (colour[channel] - part) * share) as Rgba
    }
  }
  return stops[stops.length - 1][1]
}

const SERIES: Record<MapLayer, GridSeries> = { temperature: 'temperature', precipitation: 'precipitation', wind: 'wind', cloud: 'cloud' }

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

/** Web Mercator back: world pixels at one zoom as a position. */
export function unproject(x: number, y: number, zoom: number): { latitude: number; longitude: number } {
  const size = TILE * 2 ** zoom
  return { longitude: x / size * 360 - 180, latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI }
}

export type View = { zoom: number; x: number; y: number }
export function centerView(place: { latitude: number; longitude: number }): View {
  return { zoom: CENTER_ZOOM, ...project(place.latitude, place.longitude, CENTER_ZOOM) }
}
/** The view one zoom level in (1) or out (-1), keeping its middle where it is. */
export function zoomed(view: View, step: 1 | -1): View {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom + step))
  const scale = 2 ** (zoom - view.zoom)
  return { zoom, x: view.x * scale, y: view.y * scale }
}

export type Bounds = { south: number; west: number; north: number; east: number }
/** The grid bounds for a view: the shown area grown to round steps (so small pans reuse a grid), at most the world's latitudes. */
export function gridBounds(view: View, width: number, height: number): Bounds {
  const north = unproject(view.x, Math.max(0, view.y - height / 2), view.zoom).latitude
  const south = unproject(view.x, Math.min(TILE * 2 ** view.zoom, view.y + height / 2), view.zoom).latitude
  const west = unproject(view.x - width / 2, view.y, view.zoom).longitude
  const east = unproject(view.x + width / 2, view.y, view.zoom).longitude
  const lonStep = gridStep((east - west) / (GRID_COLUMNS - 1)), latStep = gridStep((north - south) / (GRID_ROWS - 1))
  const snappedWest = Math.floor(west / lonStep) * lonStep
  const snappedNorth = Math.min(Math.ceil(north / latStep) * latStep, 85)
  const snappedSouth = Math.max(-85, snappedNorth - latStep * GRID_ROWS)
  return { south: snappedSouth, west: snappedWest, north: snappedNorth, east: snappedWest + lonStep * GRID_COLUMNS }
}

/** The layer's shading: `GRID_COLUMNS`×`SHADE_ROWS` RGBA pixels and the world pixels (at `zoom`) they are stretched over. */
export interface Shade { pixels: Uint8ClampedArray; x: number; y: number; width: number; height: number }

/**
 * The grid rows are even in latitude but the map is Mercator, so the shade is resampled into rows even on screen, each
 * blending the two grid rows around its latitude; the map stretches it with smoothing over the grid's whole area. Every
 * cell's colour is worked out once, not once for every screen row that blends it.
 */
export function shadeLayer(grid: Grid, layer: MapLayer, frame: number, bounds: Bounds, zoom: number): Shade {
  const { north, south, west, east } = bounds
  const values = grid.series[SERIES[layer]], offset = frame * GRID_POINTS
  const cells = new Float64Array(GRID_POINTS * 4)
  for (let point = 0; point < GRID_POINTS; point++) {
    const value = values[offset + point]
    if (value === undefined || Number.isNaN(value)) continue
    cells.set(layerColor(layer, value), point * 4)
  }
  const topLeft = project(north, west, zoom), bottomRight = project(south, east, zoom)
  const pixels = new Uint8ClampedArray(GRID_COLUMNS * SHADE_ROWS * 4)
  for (let line = 0; line < SHADE_ROWS; line++) {
    const latitude = unproject(topLeft.x, topLeft.y + (line + 0.5) / SHADE_ROWS * (bottomRight.y - topLeft.y), zoom).latitude
    const exact = Math.max(0, Math.min(GRID_ROWS - 1, (north - latitude) / (north - south) * GRID_ROWS - 0.5))
    const upper = Math.floor(exact), lower = Math.min(GRID_ROWS - 1, upper + 1), share = exact - upper
    for (let column = 0; column < GRID_COLUMNS; column++) {
      const a = (upper * GRID_COLUMNS + column) * 4, b = (lower * GRID_COLUMNS + column) * 4, at = (line * GRID_COLUMNS + column) * 4
      for (let channel = 0; channel < 3; channel++) pixels[at + channel] = cells[a + channel] + (cells[b + channel] - cells[a + channel]) * share
      pixels[at + 3] = Math.round((cells[a + 3] + (cells[b + 3] - cells[a + 3]) * share) * 255)
    }
  }
  return { pixels, x: topLeft.x, y: topLeft.y, width: bottomRight.x - topLeft.x, height: bottomRight.y - topLeft.y }
}

/** A value label of the layer at its grid point, in world pixels; `direction` is where the wind blows from, for its arrow. */
export interface Label { x: number; y: number; text: string; direction: number | null }

/**
 * The layer's value labels, thinned to every second point when the cells are small (`step`). Positions are in world
 * pixels at `zoom`, so a pan only moves them; precipitation under 0.1 mm and cloud under 5 % are left unlabelled.
 */
export function layerLabels(grid: Grid, layer: MapLayer, frame: number, bounds: Bounds, zoom: number, units: UnitChoice): { labels: Label[]; step: number } {
  const { north, south, west, east } = bounds
  const at = (row: number, column: number) => project(north - (row + 0.5) * (north - south) / GRID_ROWS, west + (column + 0.5) * (east - west) / GRID_COLUMNS, zoom)
  const first = at(0, 0), lastColumn = at(0, GRID_COLUMNS - 1), lastRow = at(GRID_ROWS - 1, GRID_COLUMNS - 1)
  const cellWidth = (lastColumn.x - first.x) / (GRID_COLUMNS - 1), cellHeight = (lastRow.y - first.y) / (GRID_ROWS - 1)
  const step = cellWidth >= 44 && cellHeight >= 30 ? 1 : 2
  const labels: Label[] = []
  for (let row = 0; row < GRID_ROWS; row += step) {
    for (let column = 0; column < GRID_COLUMNS; column += step) {
      const point = row * GRID_COLUMNS + column
      const value = gridValue(grid, SERIES[layer], frame, point)
      if (value === null || (layer === 'precipitation' && value < 0.1) || (layer === 'cloud' && value < 5)) continue
      const text = layer === 'temperature' ? temperature(value, units.temperature) : layer === 'wind' ? wind(value, units.wind).replace(/\s.*$/, '') : layer === 'precipitation' ? value.toFixed(1) : `${Math.round(value)}%`
      labels.push({ ...at(row, column), text, direction: layer === 'wind' ? gridValue(grid, 'windDirection', frame, point) : null })
    }
  }
  return { labels, step }
}
