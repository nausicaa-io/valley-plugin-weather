import { describe, expect, it } from 'vitest'
import { waitFor } from '@testing-library/react'
import { forecastStore } from '../src/forecasts'
import { registerWeatherPanel } from '../src/panel'
import { lastSky, skyKey } from '../src/weather'
import { forecast, harness, place, settle, t } from './harness'

const zurich = place('Zürich'), tokyo = place('Tokyo', 35.69, 139.69)

describe('shared forecasts', () => {
  it('asks the backend once per place while a request runs or the answer is fresh, and remembers the sky', async () => {
    const h = harness()
    const store = forecastStore(h.api)
    expect(forecastStore(h.api)).toBe(store)
    lastSky.delete(skyKey(zurich))
    const [a, b] = await Promise.all([store.load(zurich), store.load({ latitude: zurich.latitude, longitude: zurich.longitude })])
    expect(a).toBe(b)
    expect(await store.load(zurich)).toBe(a)
    expect(h.calls).toEqual([['forecast', { latitude: 47.37, longitude: 8.55, days: 16, hours: 48 }]])
    expect(store.peek(zurich)).toBe(a)
    expect(store.peek(tokyo)).toBeUndefined()
    expect(lastSky.get(skyKey(zurich))).toEqual({ code: forecast.current.code, isDay: forecast.current.isDay })
  })
  it('forgets a failed request so the next one asks again', async () => {
    let fail = true
    const h = harness({}, () => { if (fail) throw new Error('serviceError'); return forecast })
    const store = forecastStore(h.api)
    await expect(store.load(tokyo)).rejects.toThrow('serviceError')
    expect(store.peek(tokyo)).toBeUndefined()
    fail = false
    await expect(store.load(tokyo)).resolves.toMatchObject({ timezone: 'Europe/Zurich' })
    expect(h.calls).toHaveLength(2)
  })
  it('shows a place another view already loaded at once, without skeleton rows', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    await forecastStore(h.api).load(zurich)
    await forecastStore(h.api).load(tokyo)
    registerWeatherPanel(h.api, { t })
    const view = h.show('weather.panel')
    expect(view.container.querySelectorAll('.weather-skeleton')).toHaveLength(0)
    expect([...view.container.querySelectorAll('.weather-panel-temp b')].map(cell => cell.textContent)).toEqual(['2°', '2°'])
    await settle()
    expect(h.calls).toHaveLength(2)
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2))
  })
})
