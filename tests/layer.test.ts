import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gridBounds, layerColor, layerLabels, MAP_LAYERS, project, SHADE_ROWS, shadeLayer, unproject, type Bounds, type MapLayer } from '../src/layer'
import { GRID_COLUMNS, GRID_POINTS, GRID_ROWS, unpackGrid, type Grid, type GridSeries } from '../src/weather'
import { packGrid } from './harness'

/** The shading as Weather 1.12 drew it, one layerColor per blended cell, kept here to pin the faster version to the same bytes. */
function referenceShade(grid: Grid, layer: MapLayer, frame: number, bounds: Bounds, zoom: number): Uint8ClampedArray {
  const { north, south, west, east } = bounds
  const series: GridSeries = layer
  const topLeft = project(north, west, zoom), bottomRight = project(south, east, zoom)
  const data = new Uint8ClampedArray(GRID_COLUMNS * SHADE_ROWS * 4)
  const colour = (row: number, column: number) => {
    const value = grid.series[series][frame * GRID_POINTS + row * GRID_COLUMNS + column]
    return Number.isNaN(value) ? [0, 0, 0, 0] : layerColor(layer, value)
  }
  for (let line = 0; line < SHADE_ROWS; line++) {
    const latitude = unproject(topLeft.x, topLeft.y + (line + 0.5) / SHADE_ROWS * (bottomRight.y - topLeft.y), zoom).latitude
    const exact = Math.max(0, Math.min(GRID_ROWS - 1, (north - latitude) / (north - south) * GRID_ROWS - 0.5))
    const upper = Math.floor(exact), lower = Math.min(GRID_ROWS - 1, upper + 1), share = exact - upper
    for (let column = 0; column < GRID_COLUMNS; column++) {
      const a = colour(upper, column), b = colour(lower, column)
      const mixed = a.map((part, channel) => part + (b[channel] - part) * share)
      data.set([mixed[0], mixed[1], mixed[2], Math.round(mixed[3] * 255)], (line * GRID_COLUMNS + column) * 4)
    }
  }
  return data
}

const RANGES: Record<GridSeries, [number, number]> = { temperature: [-25, 40], precipitation: [0, 22], wind: [0, 90], windDirection: [0, 360], cloud: [0, 100] }
/** A grid with values spread over each layer's whole scale and a few holes. */
function sampleGrid(frames: number): Grid {
  return unpackGrid(packGrid(Array.from({ length: frames }, (_, index) => index * 3_600_000), (series, frame, point) => {
    if ((point * 7 + frame) % 23 === 0) return null
    const [low, high] = RANGES[series]
    return low + ((point * 37 + frame * 11) % 101) / 100 * (high - low)
  }))
}

describe('weather layer drawing', () => {
  it('shades every layer, frame and zoom with exactly the bytes of the 1.12 drawing', () => {
    const grid = sampleGrid(3)
    for (const [latitude, longitude, zoom] of [[47.37, 8.55, 8], [-33.9, 151.2, 5], [64.1, -21.9, 3], [0, 0, 11]]) {
      const view = { zoom, ...project(latitude, longitude, zoom) }
      const bounds = gridBounds(view, 1000, 420)
      for (const layer of MAP_LAYERS) for (let frame = 0; frame < 3; frame++) {
        const shade = shadeLayer(grid, layer, frame, bounds, zoom)
        expect(shade.pixels).toEqual(referenceShade(grid, layer, frame, bounds, zoom))
        const topLeft = project(bounds.north, bounds.west, zoom), bottomRight = project(bounds.south, bounds.east, zoom)
        expect([shade.x, shade.y, shade.width, shade.height]).toEqual([topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y])
      }
    }
  })
  it('labels the values in the shown units at their grid points, thinned when the cells are small', () => {
    const grid = sampleGrid(1)
    const bounds = { south: 44, west: 4, north: 51, east: 14 }
    const units = { temperature: 'f', wind: 'kn', precipitation: 'mm', pressure: 'hpa' }
    const wide = layerLabels(grid, 'temperature', 0, bounds, 9, units)
    expect(wide.step).toBe(1)
    expect(wide.labels.length).toBeGreaterThan(50)
    // The first grid point is a hole, so the first label is the second point's.
    expect(wide.labels[0]).toMatchObject({ ...project(50.5, 5.5, 9), direction: null })
    expect(wide.labels.every(label => label.text.endsWith('°'))).toBe(true)
    const narrow = layerLabels(grid, 'wind', 0, bounds, 3, units)
    expect(narrow.step).toBe(2)
    expect(narrow.labels.length).toBeLessThanOrEqual(Math.ceil(GRID_ROWS / 2) * Math.ceil(GRID_COLUMNS / 2))
    expect(narrow.labels.every(label => /^\d+$/.test(label.text) && label.direction !== null)).toBe(true)
    expect(layerLabels(grid, 'precipitation', 0, bounds, 9, units).labels.every(label => Number(label.text) >= 0.1)).toBe(true)
  })
})

describe('bundle', () => {
  it('leaves the SDK contracts Weather does not use out of the built UI', () => {
    const bundle = readFileSync(join(process.cwd(), 'runtime/index.js'), 'utf8')
    for (const unused of ['workspace.bookmark', 'agent.toolProvider', 'browser.automation', 'contacts.directory', 'geo.search']) expect(bundle).not.toContain(`"${unused}"`)
    for (const used of ['workspace.surface', 'workspace.details', 'metadata.plugin']) expect(bundle).toContain(`"${used}"`)
  })
})
