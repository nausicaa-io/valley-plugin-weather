import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { registerWeatherPanel, savedPlaces } from '../src/panel'
import { parseForecast } from '../src/backend/index'
import en from '../locales/en.json'
import config from '../config.json'
import { SAMPLE } from './sample'

const t = (key: string) => (en as Record<string, string>)[key] ?? key
const forecast = parseForecast(SAMPLE, 24)
const place = (name: string) => ({ name, region: '', country: 'Switzerland', latitude: 47, longitude: 8 })

function mount(settings: Record<string, unknown>, answers: (name: string, input: Record<string, unknown>) => unknown = name => name === 'geocode' ? place('Bern') : forecast) {
  const mock = createMockValleyApi()
  const calls: [string, Record<string, unknown>][] = []
  const listeners = new Set<() => void>()
  mock.api.backend.call = vi.fn(async (name: string, input: Record<string, unknown>) => { calls.push([name, input]); return answers(name, input) }) as unknown as typeof mock.api.backend.call
  mock.api.settings.get = () => settings
  mock.api.settings.set = vi.fn(async (key: string, value: unknown) => { settings[key] = value; for (const listener of listeners) listener(); return { ok: true } }) as unknown as typeof mock.api.settings.set
  mock.api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  mock.api.settings.core.get = () => undefined
  const menu = vi.fn(async () => null as string | null)
  mock.api.ui.openMenu = menu as unknown as typeof mock.api.ui.openMenu
  let Panel: ComponentType | undefined
  mock.api.registerView = vi.fn((key: string, view: ComponentType) => { if (key === 'weather.panel') Panel = view }) as unknown as typeof mock.api.registerView
  registerWeatherPanel(mock.api, { t })
  const view = render(mock.api.React.createElement(Panel!))
  return { view, calls, settings, menu, set: mock.api.settings.set }
}

describe('weather sidebar panel', () => {
  it('joins the left sidebar, so the Icon Rail lists it', () => {
    expect(config.uiSlots.left_sidebar).toBe('weather.panel')
    expect(config.settingsSchema.fields.find(field => field.key === 'places')).toMatchObject({ settingsVisible: false, default: [] })
  })
  it('keeps saved places in order without blanks or repeats', () => {
    expect(savedPlaces(['Zürich', ' ', 'zurich', 'Bern', 3, 'x'.repeat(101)])).toEqual(['Zürich', 'Bern'])
    expect(savedPlaces(undefined)).toEqual([])
  })
  it('lists each place with its current weather and opens its forecast on a click', async () => {
    const { view } = mount({ places: ['Zürich', 'Tokyo'] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2))
    await waitFor(() => expect(view.container.textContent).toContain('Slight rain'))
    const row = view.container.querySelector('.weather-panel-row')!
    expect(row.textContent).toContain('Zürich')
    expect(row.textContent).toContain('2°')
    expect(row.textContent).toContain('4° / 0°')
    expect(view.container.querySelector('.weather-fence')).toBeNull()
    fireEvent.click(row)
    await waitFor(() => expect(view.container.querySelectorAll('.weather-fence-day')).toHaveLength(2))
    expect(row.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(row)
    expect(view.container.querySelector('.weather-fence')).toBeNull()
  })
  it('falls back to the Default location and says how to add places', async () => {
    const withDefault = mount({ places: [], defaultLocation: 'Zürich' })
    await waitFor(() => expect(withDefault.view.container.querySelector('.weather-panel-row')!.textContent).toContain('Zürich'))
    withDefault.view.unmount()
    const empty = mount({})
    expect(empty.view.container.textContent).toContain('Add a place above')
  })
  it('adds a place Open-Meteo knows and refuses unknown or repeated ones', async () => {
    const { view, settings, calls } = mount({ places: ['Zürich'] }, (name, input) => name === 'geocode' ? (input.query === 'Atlantis' ? null : place(String(input.query))) : forecast)
    const input = view.container.querySelector('input')!
    fireEvent.change(input, { target: { value: 'Atlantis' } })
    fireEvent.submit(view.container.querySelector('form')!)
    await waitFor(() => expect(view.container.textContent).toContain('No place called “Atlantis” was found.'))
    expect(settings.places).toEqual(['Zürich'])
    fireEvent.change(input, { target: { value: 'zurich' } })
    fireEvent.submit(view.container.querySelector('form')!)
    await waitFor(() => expect(view.container.textContent).toContain('zurich is already in the list.'))
    fireEvent.change(input, { target: { value: 'Bern' } })
    fireEvent.submit(view.container.querySelector('form')!)
    await waitFor(() => expect(settings.places).toEqual(['Zürich', 'Bern']))
    expect(calls.filter(call => call[0] === 'geocode').map(call => call[1].query)).toContain('Bern')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2))
    expect(view.container.querySelector('.weather-fence')).not.toBeNull()
  })
  it('moves and removes a place from its menu', async () => {
    const { view, settings, menu } = mount({ places: ['Zürich', 'Bern', 'Tokyo'] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(3))
    const rows = () => [...view.container.querySelectorAll('.weather-panel-row')]
    menu.mockResolvedValueOnce('up')
    fireEvent.contextMenu(rows()[1])
    await waitFor(() => expect(settings.places).toEqual(['Bern', 'Zürich', 'Tokyo']))
    const items = (menu.mock.calls[0] as unknown[])[0] as { id?: string; enabled?: boolean }[]
    expect(items.find(item => item.id === 'up')!.enabled).toBe(true)
    menu.mockResolvedValueOnce('remove')
    fireEvent.contextMenu(rows()[2])
    await waitFor(() => expect(settings.places).toEqual(['Bern', 'Zürich']))
  })
})
