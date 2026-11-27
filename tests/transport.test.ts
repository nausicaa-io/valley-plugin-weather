import { describe, expect, it } from 'vitest'
import { MessageChannel } from 'node:worker_threads'
import { createUiChannel, type UiChannelPort } from '@valley/plugin-sdk/uiChannel'
import { parseForecast, parseGrid } from '../src/backend/index'
import { GRID_POINTS, gridValue, reviveForecast, unpackGrid, type Forecast, type GridData } from '../src/weather'
import { SAMPLE } from './sample'

/** Two ends of the SDK's own UI channel (the one between the app and the plugin frame), over a real message port. */
function channel() {
  const { port1, port2 } = new MessageChannel()
  const host = createUiChannel(port1 as unknown as UiChannelPort), frame = createUiChannel(port2 as unknown as UiChannelPort)
  return { host, frame, close: () => { host.close(); frame.close(); port1.close(); port2.close() } }
}

describe('answers on the UI channel', () => {
  it('refuses a forecast with NaN in it, which is why the backend sends null', async () => {
    const { host, frame, close } = channel()
    const forecast = parseForecast(SAMPLE, 24)
    host.handle('raw', () => forecast)
    host.handle('wire', () => JSON.parse(JSON.stringify(forecast)))
    await expect(frame.call('raw')).rejects.toThrow(/finite/)
    const revived = reviveForecast(await frame.call<Forecast>('wire'))
    expect(revived.current.temperature).toBe(forecast.current.temperature)
    expect(Number.isNaN(revived.hourly[0].apparent)).toBe(true)
    close()
  })
  it('carries the packed weather grid as one byte array, NaN included', async () => {
    const { host, frame, close } = channel()
    const body = Array.from({ length: GRID_POINTS }, (_, index) => ({ current: { time: 100, temperature_2m: index, cloud_cover: null }, hourly: { time: [3600], temperature_2m: [index + 1] } }))
    host.handle('grid', () => parseGrid(body))
    const answer = await frame.call<GridData>('grid')
    expect(Object.prototype.toString.call(answer.values)).toBe('[object Uint8Array]')
    const grid = unpackGrid(answer)
    expect(gridValue(grid, 'temperature', 0, 7)).toBe(7)
    expect(gridValue(grid, 'temperature', 1, GRID_POINTS - 1)).toBe(GRID_POINTS)
    expect(gridValue(grid, 'cloud', 0, 0)).toBeNull()
    close()
  })
  it('would refuse the grid as numbers in typed arrays other than bytes', async () => {
    const { host, frame, close } = channel()
    host.handle('floats', () => ({ values: new Float64Array(4) }))
    await expect(frame.call('floats')).rejects.toThrow(/plain objects/)
    close()
  })
})
