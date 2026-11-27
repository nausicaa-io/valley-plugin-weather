import { describe, expect, it } from 'vitest'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { Profiler, type ComponentType } from 'react'
import { writeFileSync } from 'node:fs'
import { registerWeatherPanel } from '../src/panel'
import { registerWeatherPage } from '../src/page'
import { registerWeatherSidebar } from '../src/sidebar'
import { forecast, gridAnswer, harness, place, settle, t } from './harness'

const PLACES = [place('Zürich'), place('Tokyo', 35.69, 139.69), place('Bern', 46.95, 7.45), place('Lima', -12.05, -77.04), place('Oslo', 59.91, 10.75), place('Perth', -31.95, 115.86)]
const results: Record<string, unknown> = {}

/** Renders a registered view inside a Profiler: commits and React render time (ms) since the last reset. */
function profiled(h: ReturnType<typeof harness>, key: string, props: Record<string, unknown> = {}) {
  const view = (h.api.registerView as unknown as { mock: { calls: [string, ComponentType<Record<string, unknown>>][] } }).mock.calls.find(([name]) => name === key)![1]
  const stats = { commits: 0, ms: 0 }
  const result = render(h.api.React.createElement(Profiler, { id: key, onRender: (_id: string, _phase: string, actual: number) => { stats.commits++; stats.ms += actual } }, h.api.React.createElement(view, props)))
  return { ...result, stats, reset: () => { stats.commits = 0; stats.ms = 0 } }
}

describe('hot paths', () => {
  it('asks each place once for the panel, the right sidebar and the page with its pins', async () => {
    const h = harness({ home: PLACES[0], places: PLACES })
    registerWeatherPanel(h.api, { t })
    registerWeatherSidebar(h.api, { t })
    registerWeatherPage(h.api, { t })
    profiled(h, 'weather.panel')
    profiled(h, 'weather.today')
    const page = profiled(h, 'weather.page', { instanceId: 'place:47.3700,8.5500', navigation: {} })
    await waitFor(() => expect(page.container.querySelectorAll('.weather-chart')).toHaveLength(2))
    await settle()
    const forecasts = h.calls.filter(([name]) => name === 'forecast')
    results.forecastCalls = forecasts.length
    results.forecastKeys = new Set(forecasts.map(([, input]) => JSON.stringify(input))).size
    expect(forecasts.length).toBe(PLACES.length)
    expect(new Set(forecasts.map(([, input]) => `${input.latitude},${input.longitude}`)).size).toBe(PLACES.length)
  })

  it('leaves the place list alone when unrelated app state changes', async () => {
    const h = harness({ home: PLACES[0], places: PLACES })
    registerWeatherPanel(h.api, { t })
    const panel = profiled(h, 'weather.panel')
    await waitFor(() => expect(panel.container.querySelectorAll('.weather-skeleton')).toHaveLength(0))
    await settle()
    act(() => h.emitState({ activePluginTab: { pluginId: h.api.pluginId, instanceId: 'place:35.6900,139.6900' } } as never))
    await settle()
    panel.reset()
    for (let index = 0; index < 50; index++) act(() => h.emitState({ activePluginTab: { pluginId: h.api.pluginId, instanceId: 'place:35.6900,139.6900' } } as never))
    results.stateChurn = { ...panel.stats }
    expect(panel.stats.commits).toBe(0)
  })

  it('pans the map and hovers the charts without redrawing what did not change', async () => {
    const h = harness({ home: PLACES[0], places: PLACES }, name => name === 'weather.grid' ? gridAnswer(25) : forecast)
    registerWeatherPage(h.api, { t })
    const page = profiled(h, 'weather.page', { instanceId: 'place:47.3700,8.5500', navigation: {} })
    await waitFor(() => expect(page.container.querySelector('.weather-map-slider')).not.toBeNull())
    await settle()
    const map = page.container.querySelector('.weather-map')!
    const layer = () => (page.container.querySelector('.weather-map-tiles') as HTMLElement).style.transform
    const tiles = () => [...page.container.querySelectorAll<HTMLElement>('.weather-map-tile')].map(tile => `${tile.style.left},${tile.style.top}`)
    const before = { layer: layer(), tiles: tiles() }
    page.reset()
    fireEvent.pointerDown(map, { button: 0, pointerId: 1, clientX: 100, clientY: 100 })
    for (let step = 1; step <= 30; step++) fireEvent.pointerMove(map, { pointerId: 1, clientX: 100 + step * 3, clientY: 100 + step })
    fireEvent.pointerUp(map, { pointerId: 1 })
    results.mapPan = { ...page.stats }
    // The tile layer moves with the view; the tiles inside it keep their places, so a pan renders none of them again.
    expect(layer()).not.toBe(before.layer)
    expect(tiles().slice(0, before.tiles.length)).toEqual(before.tiles)
    const svg = page.container.querySelector('.weather-chart svg')!
    page.reset()
    for (let step = 0; step < 30; step++) fireEvent.pointerMove(svg, { clientX: 40 + step * 10, clientY: 50 })
    results.chartHover = { ...page.stats }
    await settle()
  })

  it('drags a place row without re-rendering every other row', async () => {
    const h = harness({ home: PLACES[0], places: PLACES })
    registerWeatherPanel(h.api, { t })
    const panel = profiled(h, 'weather.panel')
    await waitFor(() => expect(panel.container.querySelectorAll('.weather-skeleton')).toHaveLength(0))
    await settle()
    const list = panel.container.querySelector('.weather-panel-list')!
    const row = panel.container.querySelector('.weather-panel-row')!
    panel.reset()
    fireEvent.pointerDown(row, { button: 0, pointerId: 2, clientY: 10 })
    for (let step = 1; step <= 20; step++) fireEvent.pointerMove(list, { pointerId: 2, clientY: 10 + step * 4 })
    fireEvent.pointerCancel(list, { pointerId: 2 })
    results.rowDrag = { ...panel.stats }
    // Only the dragged row and the drop line change while the pointer moves over the same gap.
    expect(panel.stats.commits).toBeLessThanOrEqual(4)
    await settle()
    if (process.env.WEATHER_PERF_OUT) writeFileSync(process.env.WEATHER_PERF_OUT, JSON.stringify(results, null, 2))
  })
})
