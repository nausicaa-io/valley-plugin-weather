import { describe, expect, it, vi } from 'vitest'
import { act, render, waitFor } from '@testing-library/react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { registerWeatherFence } from '../src/fence'
import { parseForecast } from '../src/backend/index'
import en from '../locales/en.json'
import { SAMPLE } from './sample'

const t = (key: string) => (en as Record<string, string>)[key] ?? key

function mount(answers: (name: string, input: Record<string, unknown>) => unknown, settings: Record<string, unknown> = {}, core: Record<string, unknown> = {}) {
  const mock = createMockValleyApi()
  const calls: [string, Record<string, unknown>][] = []
  mock.api.backend.call = vi.fn(async (name: string, input: Record<string, unknown>) => { calls.push([name, input]); return answers(name, input) }) as unknown as typeof mock.api.backend.call
  mock.api.settings.get = () => settings
  mock.api.settings.core.get = (key: string) => core[key]
  let renderer: ((code: string, el: HTMLElement) => unknown) | undefined
  mock.api.markdown.registerCodeBlockRenderer = vi.fn((_lang: string, fn: typeof renderer) => { renderer = fn; return () => {} }) as unknown as typeof mock.api.markdown.registerCodeBlockRenderer
  mock.api.ui.renderReact = ((el: HTMLElement, node: Parameters<typeof render>[0]) => { const view = render(node, { container: el }); return () => view.unmount() }) as typeof mock.api.ui.renderReact
  registerWeatherFence(mock.api, { t })
  return {
    calls,
    show(code: string) { const host = document.body.appendChild(document.createElement('div')); renderer!(code, host); return host }
  }
}

const forecast = parseForecast(SAMPLE, 24)
const zurich = { name: 'Zurich', region: 'Canton of Zurich', country: 'Switzerland', latitude: 47.37, longitude: 8.55 }

describe('weather fence view', () => {
  it('renders now, the hours and the days for a place', async () => {
    const view = mount(name => name === 'geocode' ? zurich : forecast)
    const host = view.show('location: Zürich\ndays: 2')
    await waitFor(() => expect(host.textContent).toContain('Slight rain'))
    expect(view.calls).toEqual([['geocode', { query: 'Zürich', language: 'en' }], ['forecast', { latitude: 47.37, longitude: 8.55, days: 16, hours: 48 }]])
    const text = host.textContent!
    expect(host.querySelector('.weather-fence-title')!.textContent).toBe('Zürich')
    expect(host.querySelector('.weather-fence-place')!.textContent).toBe('Canton of Zurich, Switzerland')
    expect(text).toContain('Feels like -1°')
    expect(text).toContain('7 km/h N')
    expect(text).toContain('92 %')
    expect(text).toContain('1014 hPa')
    expect(text).toContain('07:40')
    expect(text).toContain('Now')
    expect(text).toContain('Today')
    expect(text).toContain('80 %')
    expect(text).toContain('Weather data by Open-Meteo.com')
    expect(host.querySelectorAll('.weather-fence-hour')).toHaveLength(3)
    expect(host.querySelectorAll('.weather-fence-day')).toHaveLength(2)
    expect(host.querySelector('a')!.getAttribute('href')).toBe('https://open-meteo.com/')
  })
  it("shows only the days and hours it names, cut from the place's full forecast", async () => {
    const view = mount(() => forecast)
    const host = view.show('latitude: 47.37\nlongitude: 8.55\ndays: 1\nhours: 2')
    await waitFor(() => expect(host.querySelectorAll('.weather-fence-day')).toHaveLength(1))
    expect(host.querySelectorAll('.weather-fence-hour')).toHaveLength(2)
    expect(view.calls).toEqual([['forecast', { latitude: 47.37, longitude: 8.55, days: 16, hours: 48 }]])
  })
  it('uses coordinates without geocoding and follows the app units', async () => {
    const view = mount(() => forecast, {}, { units: { temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg' }, timeFormat: '12h' })
    const host = view.show('name: Summit\nlatitude: 45.9763\nlongitude: 7.6586\nview: current')
    await waitFor(() => expect(host.textContent).toContain('Summit'))
    expect(view.calls.map(call => call[0])).toEqual(['forecast'])
    expect(host.textContent).toContain('35°')
    expect(host.textContent).toContain('4 mph')
    expect(host.textContent).toContain('29.96 inHg')
    expect(host.textContent).toContain('7:40 AM')
    expect(host.querySelector('.weather-fence-place')!.textContent).toBe('45.98, 7.66')
    expect(host.querySelector('.weather-fence-hours')).toBeNull()
  })
  it('falls back to the home place and explains when there is none', async () => {
    const view = mount(() => forecast, { home: { name: 'Zürich', region: 'Zurich', country: 'Switzerland', latitude: 47.37, longitude: 8.55 } })
    const host = view.show('view: daily')
    await waitFor(() => expect(host.querySelectorAll('.weather-fence-day')).toHaveLength(2))
    expect(view.calls).toEqual([['forecast', { latitude: 47.37, longitude: 8.55, days: 16, hours: 48 }]])
    expect(host.querySelector('.weather-fence-title')!.textContent).toBe('Zürich')
    expect(host.querySelector('.weather-fence-now')).toBeNull()
    const empty = mount(() => forecast).show('view: current')
    expect(empty.textContent).toContain('choose a home place')
  })
  it('tries a failed load again after a minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let calls = 0
      const view = mount(() => { if (++calls === 1) throw new Error('rateLimit'); return forecast })
      const host = view.show('latitude: 1\nlongitude: 2\nview: current')
      await waitFor(() => expect(host.textContent).toContain('too many requests'))
      await act(() => vi.advanceTimersByTimeAsync(60_000))
      await waitFor(() => expect(host.textContent).toContain('Slight rain'))
      expect(calls).toBe(2)
    } finally { vi.useRealTimers() }
  })
  it('names an unknown place, a service problem and a bad block', async () => {
    const missing = mount(() => null).show('location: Atlantis')
    await waitFor(() => expect(missing.textContent).toContain('No place called “Atlantis” was found.'))
    const limited = mount(() => { throw new Error('rateLimit') }).show('latitude: 1\nlongitude: 2')
    await waitFor(() => expect(limited.textContent).toContain('too many requests'))
    const bad = mount(() => forecast).show('location: Bern\nview: radar')
    expect(bad.textContent).toContain('Unknown view “radar”')
  })
})
