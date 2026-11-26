import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, waitFor } from '@testing-library/react'
import { registerWeatherSidebar } from '../src/sidebar'
import { instancePoint, openWeatherPage, placeInstance, registerWeatherPage } from '../src/page'
import { registerWeatherSettings } from '../src/settings'
import { CENTER_ZOOM, centerView, fitView, project, zoomed } from '../src/map'
import { niceStep } from '../src/charts'
import { daylight, publishPageDetails, registerWeatherDetails } from '../src/details'
import { lastSky, placeFromAddress, savedPlaces, skyKey } from '../src/weather'
import { forecast, harness, place, settle, t } from './harness'

const zurich = place('Zürich'), tokyo = place('Tokyo', 35.69, 139.69)

describe('right sidebar', () => {
  it('opens on the home place and switches to another place from its header', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    registerWeatherSidebar(h.api, { t })
    const view = h.show('weather.today')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-fence-day')).toHaveLength(2))
    expect(view.container.querySelector('.weather-today-place')!.textContent).toBe('Zürich')
    expect(view.container.querySelector('.weather-today-detail')).toBeNull()
    expect(h.calls[0]).toEqual(['forecast', { latitude: 47.37, longitude: 8.55, days: 7, hours: 24 }])
    fireEvent.click(view.container.querySelector('.weather-today-place')!)
    const rows = () => [...view.container.querySelectorAll('.weather-panel-row')]
    await waitFor(() => expect(rows()).toHaveLength(2))
    await settle()
    expect(view.container.querySelector('.weather-today-body')).toBeNull()
    expect(view.container.querySelector('.weather-places .weather-panel-add input')).not.toBeNull()
    expect(rows().map(row => [row.querySelector('b')!.textContent, row.classList.contains('active')])).toEqual([['Zürich', true], ['Tokyo', false]])
    expect(view.container.querySelector('.weather-today-bar [aria-label="Home"]')).toBeNull()
    expect(h.menu).not.toHaveBeenCalled()
    fireEvent.click(rows()[1])
    await waitFor(() => expect(view.container.querySelector('.weather-today-place')!.textContent).toBe('Tokyo'))
    expect(view.container.querySelector('.weather-places')).toBeNull()
    fireEvent.click(view.container.querySelector('.weather-today-place')!)
    expect(view.container.querySelector('.weather-places')).not.toBeNull()
    await settle()
    fireEvent.click(view.container.querySelector('.weather-today-place')!)
    expect(view.container.querySelector('.weather-places')).toBeNull()
    await settle()
    fireEvent.click(view.container.querySelector('.plugin-open-page')!)
    expect(h.openMainTab).toHaveBeenCalledWith({ instanceId: 'place:35.6900,139.6900', title: 'Tokyo', newTab: false })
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
  it('shows the instance place with its facts, hours, map layer, pins and charts, and switches with a pin', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    const provided: { getSnapshot(instanceId?: string): { title: string; visual?: { kind: string; src?: string } } }[] = []
    h.api.interop.extensions.provide = ((_contract: unknown, provider: never) => { provided.push(provider); return () => {} }) as typeof h.api.interop.extensions.provide
    registerWeatherPage(h.api, { t })
    const view = h.show('weather.page', { instanceId: placeInstance(tokyo), navigation: {} })
    expect(view.container.querySelector('h1')!.textContent).toBe('Tokyo')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-chart')).toHaveLength(2))
    expect(view.container.querySelectorAll('.weather-map-pin')).toHaveLength(2)
    expect(view.container.querySelectorAll('.weather-chart svg path.temp')).toHaveLength(1)
    expect(view.container.querySelectorAll('.weather-chart svg rect.range')).toHaveLength(2)
    for (const bar of view.container.querySelectorAll('.weather-chart svg rect.range')) expect(Number(bar.getAttribute('rx'))).toBeLessThanOrEqual(2)
    const dayChart = view.container.querySelectorAll('.weather-chart')[1]
    fireEvent.pointerMove(dayChart.querySelector('svg')!, { clientX: 200 })
    const tip = dayChart.querySelector('.weather-chart-tipline > .weather-chart-tip')
    expect(tip).not.toBeNull()
    expect(dayChart.querySelector('.weather-chart-tipline')!.nextElementSibling!.tagName.toLowerCase()).toBe('svg')
    fireEvent.pointerLeave(dayChart.querySelector('svg')!)
    expect(h.calls).toContainEqual(['forecast', { latitude: 35.69, longitude: 139.69, days: 16, hours: 48 }])
    expect(h.api.workspace.setMainTabTitle).toHaveBeenCalledWith('Tokyo', 'place:35.6900,139.6900')
    const tab = provided[0].getSnapshot('place:35.6900,139.6900')
    expect(tab.title).toBe('Tokyo')
    expect(tab.visual?.kind).toBe('icon')
    expect(decodeURIComponent(tab.visual!.src!)).toContain('M8.5 18l-1 3')
    expect(view.container.querySelector('.weather-chip')).toBeNull()
    expect([...view.container.querySelectorAll('.weather-fact > span')].map(label => label.textContent)).toEqual(expect.arrayContaining(['Wind', 'Gusts', 'Humidity', 'Pressure', 'Sunrise', 'Sunset']))
    expect(view.container.querySelectorAll('.weather-fence-hour').length).toBeGreaterThan(1)
    expect([...view.container.querySelectorAll('.weather-seg button')].map(button => button.textContent)).toEqual(['Temperature', 'Precipitation', 'Wind', 'Clouds'])
    await waitFor(() => expect(h.calls.some(call => call[0] === 'weather.grid')).toBe(true))
    expect(view.container.querySelector('.weather-map-legend')).not.toBeNull()
    fireEvent.click([...view.container.querySelectorAll('.weather-seg button')].find(button => button.textContent === 'Wind')!)
    expect(view.container.querySelector('.weather-seg button.active')!.textContent).toBe('Wind')
    const center = () => view.container.querySelector('.weather-map-center') as HTMLButtonElement
    expect(center().getAttribute('aria-label')).toBe('Back to this place')
    expect(center().disabled).toBe(true)
    fireEvent.click(view.container.querySelector('.weather-map-zoom button[aria-label="Zoom out"]')!)
    expect(center().disabled).toBe(false)
    fireEvent.click(center())
    expect(center().disabled).toBe(true)
    const pinsButton = () => view.container.querySelector('.weather-map-pins') as HTMLButtonElement
    expect(pinsButton().getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(pinsButton())
    expect(view.container.querySelectorAll('.weather-map-pin')).toHaveLength(0)
    expect(pinsButton().getAttribute('aria-label')).toBe('Show your places')
    fireEvent.click(pinsButton())
    expect(view.container.querySelectorAll('.weather-map-pin')).toHaveLength(2)
    await settle()
    fireEvent.click([...view.container.querySelectorAll('.weather-map-pin')].find(pin => pin.getAttribute('title') === 'Zürich')!)
    expect(view.container.querySelector('h1')!.textContent).toBe('Zürich')
    expect(view.container.querySelector('.weather-page-bar button')).toBeNull()
    expect(view.container.querySelector('.weather-hero-where')).toBeNull()
    expect(view.container.textContent).toContain('© OpenStreetMap contributors')
    await settle()
  })
  it('keeps the sky icon of a hidden tab, and asks it for a tab that was never shown', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    const provided: { getSnapshot(instanceId?: string): { title: string; visual?: { kind: string; src?: string } } }[] = []
    h.api.interop.extensions.provide = ((_contract: unknown, provider: never) => { provided.push(provider); return () => {} }) as typeof h.api.interop.extensions.provide
    registerWeatherPage(h.api, { t })
    const id = placeInstance(zurich)
    lastSky.clear()
    expect(provided[0].getSnapshot(id)).toMatchObject({ title: 'Zürich' })
    expect(provided[0].getSnapshot(id).visual).toBeUndefined()
    await waitFor(() => expect(provided[0].getSnapshot(id).visual?.kind).toBe('icon'))
    expect(provided[0].getSnapshot(id).title).toBe('Zürich')
    // A place whose sky is known (a sidebar row loaded it) opens its tab with that sky and name at once.
    lastSky.set(skyKey(tokyo), { code: 0, isDay: false })
    expect(provided[0].getSnapshot(placeInstance(tokyo)).visual?.kind).toBe('icon')
    openWeatherPage(h.api, tokyo, true)
    expect(provided[0].getSnapshot(placeInstance(tokyo)).title).toBe('Tokyo')
    const view = h.show('weather.page', { instanceId: id, navigation: {} })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-chart')).toHaveLength(2))
    view.unmount()
    expect(provided[0].getSnapshot(id).visual?.kind).toBe('icon')
    await settle()
  })
  it('steps the weather layer through the coming hours with the slider and Play', async () => {
    const point = { latitude: 47, longitude: 8, temperature: [3, 4, 5], precipitation: [0, 0.5, 1], wind: [5, 6, 7], windDirection: [90, 90, 90], cloud: [50, 60, 70] }
    const grid = { times: [Date.now(), Date.now() + 3_600_000, Date.now() + 7_200_000], points: Array.from({ length: 70 }, () => point) }
    const h = harness({ home: zurich, places: [zurich] }, name => name === 'weather.grid' ? grid : forecast)
    registerWeatherPage(h.api, { t })
    const view = h.show('weather.page', { navigation: {} })
    await waitFor(() => expect(view.container.querySelector('.weather-map-slider')).not.toBeNull())
    const slider = view.container.querySelector('.weather-map-slider') as HTMLInputElement
    expect(slider.max).toBe('2')
    expect(view.container.querySelector('.weather-map-when')!.textContent).toBe('Now')
    fireEvent.change(slider, { target: { value: '2' } })
    expect(view.container.querySelector('.weather-map-when')!.textContent).not.toBe('Now')
    const play = view.container.querySelector('.weather-map-play') as HTMLButtonElement
    fireEvent.click(play)
    expect(play.getAttribute('aria-pressed')).toBe('true')
    expect(view.container.querySelector('.weather-map-when')!.textContent).toBe('Now')
    fireEvent.click(play)
    expect(play.getAttribute('aria-pressed')).toBe('false')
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

describe('details and metadata', () => {
  it('lists the page facts for the footer and Properties Info, and the sources in Settings → Metadata', () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    const provided = new Map<string, Record<string, unknown>>()
    h.api.interop.extensions.provide = ((contract: { id: string }, provider: Record<string, unknown>) => { provided.set(contract.id, provider); return () => {} }) as unknown as typeof h.api.interop.extensions.provide
    const off = registerWeatherDetails(h.api, t)
    const details = provided.get('workspace.details') as { items: { id: string }[]; defaultItems: string[]; getSnapshot(context: unknown): { items: Record<string, { text?: string }> } }
    expect(details.items.map(item => item.id)).toEqual(expect.arrayContaining(['temperature', 'coordinates', 'elevation', 'timezone', 'source', 'mapData', 'daylight']))
    expect(details.defaultItems).toEqual(['condition', 'temperature', 'updated'])
    const context = { instanceId: 'place:47.3700,8.5500', selectedItemIds: [] }
    expect(details.getSnapshot(context).items).toEqual({})
    publishPageDetails(context.instanceId, { place: zurich, forecast, layer: 'wind' })
    const items = details.getSnapshot(context).items
    expect(items.place.text).toBe('Zürich')
    expect(items.elevation.text).toBe('408 m')
    expect(items.timezone.text).toBe('Europe/Zurich')
    expect(items.source.text).toContain('Open-Meteo')
    expect(items.mapData.text).toContain('OpenStreetMap')
    expect(items.layer.text).toBe('Wind')
    expect(items.temperature.text).toMatch(/°/)
    publishPageDetails(context.instanceId, null)
    expect(details.getSnapshot(context).items).toEqual({})
    const metadata = provided.get('metadata.plugin') as { facts(): { id: string; value: string }[] }
    const facts = Object.fromEntries(metadata.facts().map(fact => [fact.id, fact.value]))
    expect(facts['weather.places']).toBe('2')
    expect(facts['weather.home']).toBe('Zürich')
    expect(facts['weather.source']).toContain('Open-Meteo')
    expect(facts['weather.tiles']).toBe('tile.openstreetmap.org')
    expect(daylight('2026-11-25T07:44', '2026-11-25T16:41')).toBe('8 h 57 min')
    off()
  })
})

describe('settings page', () => {
  it('chooses the units like Map: metric or imperial at once, then each weather value', async () => {
    const h = harness({})
    const selects: { ariaLabel: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }[] = []
    const settingsKit = h.api.ui.settings as unknown as Record<string, unknown>
    settingsKit.SelectField = (props: (typeof selects)[number]) => { selects.push(props); return null }
    settingsKit.Section = ({ children }: { children: unknown }) => h.api.React.createElement('section', null, children as never)
    settingsKit.Row = ({ title, children }: { title: string; children?: unknown }) => h.api.React.createElement('div', null, title, children as never)
    let shared: Record<string, string> = {}
    const patches: Record<string, string>[] = []
    ;(h.api as unknown as { sharedState: { patchUnits: (patch: Record<string, string>) => Promise<boolean> } }).sharedState = { patchUnits: async patch => { patches.push(patch); shared = { ...shared, ...patch }; return true } }
    h.api.settings.core.get = ((key: string) => key === 'units' ? shared : undefined) as never
    registerWeatherSettings(h.api, { t })
    const view = h.show('weather.settings')
    const select = (label: string) => selects.filter(props => props.ariaLabel === label).at(-1)!
    expect(view.container.textContent).not.toContain('Home place')
    expect(view.container.textContent).not.toContain('Places')
    expect(select('Unit system').value).toBe('metric')
    expect(select('Temperature').options.map(option => option.label)).toEqual(['°C', '°F', 'K'])
    expect(select('Wind').options.map(option => option.label)).toContain('km/h')
    await act(async () => select('Unit system').onChange('imperial'))
    expect(patches.at(-1)).toEqual({ temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg' })
    expect(select('Unit system').value).toBe('imperial')
    await act(async () => select('Temperature').onChange('c'))
    expect(patches.at(-1)).toEqual({ temperature: 'c' })
    expect(select('Unit system').value).toBe('custom')
    expect(select('Unit system').options.map(option => option.value)).toEqual(['metric', 'imperial', 'custom'])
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
    expect(centerView(zurich)).toEqual({ zoom: CENTER_ZOOM, ...project(zurich.latitude, zurich.longitude, CENTER_ZOOM) })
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
