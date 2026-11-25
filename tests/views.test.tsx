import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, waitFor } from '@testing-library/react'
import { registerWeatherSidebar } from '../src/sidebar'
import { instancePoint, placeInstance, registerWeatherPage } from '../src/page'
import { registerWeatherSettings } from '../src/settings'
import { fitView, project, zoomed } from '../src/map'
import { niceStep } from '../src/charts'
import { placeFromAddress, savedPlaces } from '../src/weather'
import { forecast, harness, place, settle, t } from './harness'

const zurich = place('Zürich'), tokyo = place('Tokyo', 35.69, 139.69)

describe('right sidebar', () => {
  it('opens on the home place and switches to another place from its header', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    registerWeatherSidebar(h.api, { t })
    const view = h.show('weather.today')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-fence-day')).toHaveLength(2))
    expect(view.container.querySelector('.weather-today-place')!.textContent).toBe('Zürich')
    expect(h.calls[0]).toEqual(['forecast', { latitude: 47.37, longitude: 8.55, days: 7, hours: 24 }])
    h.menu.mockResolvedValueOnce('1')
    fireEvent.click(view.container.querySelector('.weather-today-place')!)
    await waitFor(() => expect(view.container.querySelector('.weather-today-place')!.textContent).toBe('Tokyo'))
    const items = (h.menu.mock.calls[0] as unknown[])[0] as { label?: string; checked?: boolean }[]
    expect(items.filter(item => item.label).map(item => [item.label, item.checked])).toEqual([['Zürich', true], ['Tokyo', false], ['Add a place', undefined]])
    fireEvent.click(view.container.querySelector('.panel-tool-btn')!)
    expect(h.openMainTab).toHaveBeenCalledWith({ instanceId: 'place:35.6900,139.6900', newTab: false })
  })
  it('asks for a home place with the address field while there is none', () => {
    const h = harness({})
    const AddressField = vi.fn(() => null)
    ;(h.api.ui.settings as unknown as { AddressField: unknown }).AddressField = AddressField
    registerWeatherSidebar(h.api, { t })
    const view = h.show('weather.today')
    expect(view.container.textContent).toContain('Where is home?')
    expect(AddressField).toHaveBeenCalled()
  })
})

describe('weather page', () => {
  it('names a place by its tab instance', () => {
    expect(placeInstance(zurich)).toBe('place:47.3700,8.5500')
    expect(instancePoint('place:47.3700,8.5500')).toEqual({ latitude: 47.37, longitude: 8.55 })
    expect(instancePoint('place:x')).toBeNull()
    expect(instancePoint(undefined)).toBeNull()
  })
  it('shows the instance place with its map pins, current weather and charts, and switches with a chip', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    registerWeatherPage(h.api, { t })
    const view = h.show('weather.page', { instanceId: placeInstance(tokyo), navigation: {} })
    expect(view.container.querySelector('h1')!.textContent).toBe('Tokyo')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-chart')).toHaveLength(2))
    expect(view.container.querySelectorAll('.weather-map-pin')).toHaveLength(2)
    expect(view.container.querySelectorAll('.weather-chart svg path.temp')).toHaveLength(1)
    expect(view.container.querySelectorAll('.weather-chart svg rect.range')).toHaveLength(2)
    expect(h.calls).toContainEqual(['forecast', { latitude: 35.69, longitude: 139.69, days: 16, hours: 48 }])
    expect(h.api.workspace.setMainTabTitle).toHaveBeenCalledWith('Weather · Tokyo', 'place:35.6900,139.6900')
    await settle()
    fireEvent.click([...view.container.querySelectorAll('.weather-chip')].find(chip => chip.textContent === 'Zürich')!)
    expect(view.container.querySelector('h1')!.textContent).toBe('Zürich')
    expect(view.container.textContent).toContain('© OpenStreetMap contributors')
    await settle()
  })
  it('invites to add a place while there is none', () => {
    const h = harness({})
    registerWeatherPage(h.api, { t })
    const view = h.show('weather.page', { navigation: {} })
    expect(view.container.textContent).toContain('Add a place to see its weather here.')
    expect(h.calls).toEqual([])
  })
})

describe('settings page', () => {
  it('sets the home place from a picked suggestion and adds places', async () => {
    const h = harness({})
    const fields: { ariaLabel: string; onChange: (value: unknown) => void }[] = []
    const settingsKit = h.api.ui.settings as unknown as Record<string, unknown>
    settingsKit.AddressField = (props: { ariaLabel: string; onChange: (value: unknown) => void }) => { fields.push(props); return null }
    settingsKit.Section = ({ children }: { children: unknown }) => h.api.React.createElement('section', null, children as never)
    settingsKit.Row = ({ title, children }: { title: string; children?: unknown }) => h.api.React.createElement('div', null, title, children as never)
    registerWeatherSettings(h.api, { t })
    const view = h.show('weather.settings')
    const field = (label: string) => fields.filter(props => props.ariaLabel === label).at(-1)!
    await act(async () => field('Home place').onChange({ text: 'Tokyo, Japan', place: { city: 'Tokyo', country: 'Japan', latitude: 35.69, longitude: 139.69 } }))
    await waitFor(() => expect(h.settings.home).toEqual({ name: 'Tokyo', region: '', country: 'Japan', latitude: 35.69, longitude: 139.69 }))
    await act(async () => field('Add a place').onChange({ text: 'Zürich', place: { city: 'Zürich', region: 'Zurich', country: 'Switzerland', latitude: 47.37, longitude: 8.55 } }))
    await waitFor(() => expect((h.settings.places as unknown[]).length).toBe(2))
    await waitFor(() => expect(view.container.querySelectorAll('.weather-settings-place')).toHaveLength(2))
    fireEvent.click(view.container.querySelector('[aria-label="Remove Tokyo"]')!)
    await waitFor(() => expect(h.settings.home).toBeNull())
    expect(h.settings.places).toEqual([{ name: 'Zürich', region: 'Zurich', country: 'Switzerland', latitude: 47.37, longitude: 8.55 }])
    await settle()
    void forecast
  })
})

describe('places, map and chart helpers', () => {
  it('reads picked addresses as places and drops broken or repeated ones', () => {
    expect(placeFromAddress({ text: 'Bahnhofstrasse 1, Zürich', place: { street: 'Bahnhofstrasse', city: 'Zürich', latitude: 47.37, longitude: 8.54 } as never })).toMatchObject({ name: 'Zürich' })
    expect(placeFromAddress({ text: 'Zürich HB', place: { name: 'Zürich HB', city: 'Zürich', latitude: 47.378, longitude: 8.54 } })).toMatchObject({ name: 'Zürich HB' })
    expect(placeFromAddress({ text: 'typed only' })).toBeNull()
    expect(savedPlaces([zurich, { ...zurich, name: 'Same spot' }, { name: '', latitude: 1, longitude: 2 }, { name: 'X', latitude: 91, longitude: 0 }, tokyo])).toEqual([zurich, tokyo])
  })
  it('projects, fits and zooms the map', () => {
    expect(project(0, 0, 0)).toEqual({ x: 128, y: 128 })
    const one = fitView([zurich], 800, 340)
    expect(one.zoom).toBe(9)
    const both = fitView([zurich, tokyo], 800, 340)
    expect(both.zoom).toBeLessThan(5)
    expect(zoomed({ zoom: 3, x: 100, y: 50 }, 1)).toEqual({ zoom: 4, x: 200, y: 100 })
    expect(zoomed({ zoom: 18, x: 1, y: 1 }, 1).zoom).toBe(18)
  })
  it('picks round chart steps', () => {
    expect(niceStep(3)).toBe(1)
    expect(niceStep(7)).toBe(2)
    expect(niceStep(18)).toBe(5)
    expect(niceStep(35)).toBe(10)
  })
})
