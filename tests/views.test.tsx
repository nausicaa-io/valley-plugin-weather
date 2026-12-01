import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, waitFor } from '@testing-library/react'
import { registerWeatherSidebar } from '../src/sidebar'
import { instancePoint, openWeatherPage, placeInstance, registerWeatherPage } from '../src/page'
import { registerWeatherSettings } from '../src/settings'
import { registerWeatherFooter } from '../src/footer'
import { CALENDAR_SLOT, registerWeatherCalendarBox } from '../src/calendarBox'
import { SNOWFLAKE } from '../src/icons'
import { render } from '@testing-library/react'
import type { PluginSlotContext } from '@valley/plugin-sdk'
import * as React from 'react'
import { CENTER_ZOOM, centerView, project, zoomed } from '../src/layer'
import { niceStep } from '../src/charts'
import { daylight, publishPageDetails, registerWeatherDetails } from '../src/details'
import { lastSky, placeFromAddress, savedPlaces, skyKey, weekday } from '../src/weather'
import { forecast, gridAnswer, harness, place, settle, t } from './harness'

const zurich = place('Zürich'), tokyo = place('Tokyo', 35.69, 139.69)

describe('right sidebar', () => {
  it('opens on the home place and switches to another place from its header', async () => {
    const h = harness({ home: zurich, places: [zurich, tokyo] })
    registerWeatherSidebar(h.api, { t })
    const view = h.show('weather.today')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-fence-day')).toHaveLength(2))
    expect(view.container.querySelector('.weather-today-place')!.textContent).toBe('Zürich')
    expect(view.container.querySelector('.weather-today-detail')).toBeNull()
    expect(h.calls[0]).toEqual(['forecast', { latitude: 47.37, longitude: 8.55, days: 16, hours: 48 }])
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
    expect(view.container.textContent).toContain('Choose a main place')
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
  it('bookmarks a Weather tab by its place and restores only that place', async () => {
    const h = harness({ home: zurich, places: [zurich] })
    const services: { capture(request: unknown): { status: string; bookmark?: { title: string; description: string; state: unknown } }; restore(raw: unknown): Promise<{ status: string }> }[] = []
    h.api.interop.services.provide = ((_contract: unknown, service: never) => { services.push(service); return () => {} }) as typeof h.api.interop.services.provide
    registerWeatherPage(h.api, { t })
    const id = placeInstance(zurich)
    const captured = services[0].capture({ surface: 'main_workspace', instanceId: id })
    expect(captured).toMatchObject({ status: 'ready', bookmark: { title: 'Zürich', state: { v: 1, latitude: 47.37, longitude: 8.55 } } })
    expect(services[0].capture({ surface: 'main_workspace' }).status).toBe('invalid')
    expect(await services[0].restore(captured.bookmark)).toEqual({ status: 'restored' })
    expect(await services[0].restore({ ...captured.bookmark, instanceId: placeInstance(tokyo) })).toEqual({ status: 'invalid' })
    await settle()
  })
  it('steps the weather layer through the coming hours with the slider and Play', async () => {
    const grid = gridAnswer(3)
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
    // Every detail names its icon, so the footer draws it before the value; Conditions shows the current sky.
    for (const value of Object.values(items) as { visual?: { kind: string; src: string } }[]) expect(value.visual).toMatchObject({ kind: 'icon', src: expect.stringMatching(/^data:image\/svg\+xml,%3Csvg/) })
    expect((items.condition as { visual?: { src: string } }).visual!.src).not.toBe((items.temperature as { visual?: { src: string } }).visual!.src)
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
    settingsKit.AddressField = () => null
    let shared: Record<string, string> = {}
    const patches: Record<string, string>[] = []
    ;(h.api as unknown as { sharedState: { patchUnits: (patch: Record<string, string>) => Promise<boolean> } }).sharedState = { patchUnits: async patch => { patches.push(patch); shared = { ...shared, ...patch }; return true } }
    h.api.settings.core.get = ((key: string) => key === 'units' ? shared : undefined) as never
    registerWeatherSettings(h.api, { t })
    const view = h.show('weather.settings')
    const select = (label: string) => selects.filter(props => props.ariaLabel === label).at(-1)!
    expect(view.container.textContent).toContain('Place')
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

describe('main place setting', () => {
  it('chooses the main place from the saved places in a dropdown, and None clears it', async () => {
    const h = harness({ places: [tokyo, zurich] })
    const selects: { ariaLabel: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }[] = []
    const settingsKit = h.api.ui.settings as unknown as Record<string, unknown>
    const AddressField = vi.fn(() => null)
    settingsKit.AddressField = AddressField
    settingsKit.SelectField = (props: (typeof selects)[number]) => { selects.push(props); return null }
    settingsKit.Section = ({ title, children }: { title: string; children: unknown }) => h.api.React.createElement('section', null, title, children as never)
    settingsKit.Row = ({ title, children }: { title: string; children?: unknown }) => h.api.React.createElement('div', null, title, children as never)
    ;(h.api as unknown as { sharedState: unknown }).sharedState = { patchUnits: async () => true }
    registerWeatherSettings(h.api, { t })
    const view = h.show('weather.settings')
    const main = () => selects.filter(props => props.ariaLabel === 'Main place').at(-1)!
    expect(view.container.textContent).toContain('Main place')
    expect(AddressField).not.toHaveBeenCalled()
    expect(main().value).toBe('')
    expect(main().options.map(option => option.label)).toEqual(['None', 'Tokyo', 'Zürich'])
    await act(async () => main().onChange(main().options[2].value))
    expect(h.settings.home).toEqual(zurich)
    expect(main().value).toBe(main().options[2].value)
    await act(async () => main().onChange(''))
    expect(h.settings.home).toBeNull()
  })
})

describe('footer chip', () => {
  it('shows the main place sky and temperature, names the place on hover and opens its page', async () => {
    const h = harness({ home: zurich, places: [zurich] })
    registerWeatherFooter(h.api, { t })
    const view = h.show('weather.footer')
    await waitFor(() => expect(view.container.querySelector('.weather-footer span')!.textContent).toMatch(/°$/))
    const chip = view.container.querySelector('.weather-footer')!
    expect(chip.querySelector('svg.weather-svg')).not.toBeNull()
    expect(chip.getAttribute('title')).toMatch(/^Zürich · Switzerland · /)
    expect(h.calls.filter(([name]) => name === 'forecast')).toHaveLength(1)
    fireEvent.click(chip)
    expect(h.openMainTab).toHaveBeenCalledWith({ instanceId: 'place:47.3700,8.5500', title: 'Zürich', newTab: false })
  })
  it('shows a muted placeholder without a main place and opens the settings on click', async () => {
    const h = harness({})
    const openOwnSettings = vi.fn()
    h.api.workspace.openOwnSettings = openOwnSettings as never
    registerWeatherFooter(h.api, { t })
    const view = h.show('weather.footer')
    const chip = view.container.querySelector('.weather-footer.is-empty')!
    expect(chip.textContent).toBe('–°')
    expect(chip.getAttribute('title')).toBe('No main place – choose one in Settings → Weather')
    fireEvent.click(chip)
    expect(openOwnSettings).toHaveBeenCalled()
    await settle()
    expect(h.calls).toEqual([])
  })
})

describe('Calendar right-sidebar box', () => {
  function provideBox(h: ReturnType<typeof harness>): { render: (context: PluginSlotContext) => unknown } {
    const registered: [string, (props: { context: PluginSlotContext }) => unknown, unknown][] = []
    ;(h.api.ui as unknown as { registerSlotView: unknown }).registerSlotView = (slot: string, component: (props: { context: PluginSlotContext }) => unknown, options: unknown) => { registered.push([slot, component, options]); return () => {} }
    registerWeatherCalendarBox(h.api, { t })
    expect(registered).toHaveLength(1)
    expect(registered[0][0]).toBe(CALENDAR_SLOT)
    expect(registered[0][2]).toEqual({ id: 'weather.calendarBox' })
    expect(CALENDAR_SLOT).toBe('calendar.rightSidebar.monthAgenda')
    const Component = registered[0][1]
    return { render: context => React.createElement(Component as never, { context }) }
  }
  const on = (date: string) => ({ slot: CALENDAR_SLOT, owner: 'calendar', data: { date } })
  const today = forecast.daily[0], later = forecast.daily[forecast.daily.length - 1]

  it('shows today\'s current sky and temperature with the day\'s high, low and rain, credits Open-Meteo and opens the page', async () => {
    const h = harness({ home: zurich, places: [zurich] })
    const box = provideBox(h)
    const view = render(box.render(on(today.date)) as never)
    await waitFor(() => expect(view.container.querySelector('.weather-calendar-now')!.textContent).toMatch(/°$/))
    const button = view.container.querySelector('.weather-calendar-box')!
    expect(button.querySelector('svg.weather-svg')).not.toBeNull()
    expect(view.container.querySelector('.weather-calendar-place')!.textContent).toBe('Zürich')
    expect(view.container.querySelector('.weather-calendar-now')!.textContent).toBe(`${Math.round(forecast.current.temperature)}°`)
    expect(view.container.querySelector('.weather-calendar-range')!.textContent).toBe(`${Math.round(today.max)}° / ${Math.round(today.min)}°`)
    const rain = view.container.querySelector('.weather-calendar-rain')!
    if (typeof today.precipitationProbability === 'number') expect(rain.textContent).toContain(`${today.precipitationProbability} %`)
    if (!Number.isNaN(today.precipitation)) expect(rain.textContent).toContain('mm')
    expect(button.getAttribute('title')).toMatch(/^Zürich · .* · Weather data by Open-Meteo\.com$/)
    expect(h.calls.filter(([name]) => name === 'forecast')).toHaveLength(1)
    fireEvent.click(button)
    expect(h.openMainTab).toHaveBeenCalledWith({ instanceId: 'place:47.3700,8.5500', title: 'Zürich', newTab: false })
  })
  it('follows the selected day: a later day shows that day\'s forecast, and a new selection redraws the box', async () => {
    const h = harness({ home: zurich, places: [zurich] })
    const box = provideBox(h)
    const view = render(box.render(on(today.date)) as never)
    await waitFor(() => expect(view.container.querySelector('.weather-calendar-now')).not.toBeNull())
    expect(later).not.toBe(today)
    view.rerender(box.render(on(later.date)) as never)
    expect(view.container.querySelector('.weather-calendar-now')!.textContent).toBe(`${Math.round(later.max)}°`)
    expect(view.container.querySelector('.weather-calendar-range')!.textContent).toBe(`${Math.round(later.max)}° / ${Math.round(later.min)}°`)
    if (typeof later.precipitationProbability === 'number') expect(view.container.querySelector('.weather-calendar-rain')!.textContent).toContain(`${later.precipitationProbability} %`)
    expect(view.container.querySelector('.weather-calendar-box')!.getAttribute('title')).toContain(weekday(later.date, 'en'))
    expect(h.calls.filter(([name]) => name === 'forecast')).toHaveLength(1)
  })
  it('draws nothing for a day without a forecast, without a main place and before the forecast arrives', async () => {
    const h = harness({ home: zurich, places: [zurich] })
    const box = provideBox(h)
    const past = render(box.render(on('2001-01-01')) as never)
    expect(past.container.querySelector('.weather-calendar-box')).toBeNull()
    await settle()
    expect(past.container.querySelector('.weather-calendar-box')).toBeNull()
    expect(past.container.textContent).toBe('')
    const beyond = render(box.render(on('2099-12-31')) as never)
    await settle()
    expect(beyond.container.textContent).toBe('')
    const none = harness({})
    const empty = render(provideBox(none).render(on(today.date)) as never)
    await settle()
    expect(empty.container.textContent).toBe('')
    expect(none.calls).toEqual([])
  })
  it('draws a snowflake instead of the drop on a snowy day', async () => {
    const snowy = { ...forecast, current: { ...forecast.current, code: 3 }, daily: forecast.daily.map(day => ({ ...day, code: 73, precipitation: 4 })) }
    const h = harness({ home: zurich, places: [zurich] }, name => name === 'weather.grid' ? { times: [], values: new Uint8Array(0) } : snowy)
    const box = provideBox(h)
    const view = render(box.render(on(today.date)) as never)
    await waitFor(() => expect(view.container.querySelector('.weather-calendar-rain')).not.toBeNull())
    const amount = view.container.querySelector('.weather-calendar-rain > span:last-child path')!.getAttribute('d')
    expect(amount).toBe(SNOWFLAKE[0].d)
  })
  it('leaves out rain Open-Meteo did not send', async () => {
    const dry = { ...forecast, daily: forecast.daily.map(day => ({ ...day, precipitationProbability: null, precipitation: null })) }
    const h = harness({ home: zurich, places: [zurich] }, name => name === 'weather.grid' ? { times: [], values: new Uint8Array(0) } : dry)
    const box = provideBox(h)
    const view = render(box.render(on(today.date)) as never)
    await waitFor(() => expect(view.container.querySelector('.weather-calendar-now')!.textContent).toMatch(/°$/))
    expect(view.container.querySelector('.weather-calendar-rain')).toBeNull()
    expect(view.container.querySelector('.weather-calendar-box')!.getAttribute('title')).not.toContain('precipitation')
  })
})

describe('places, map and chart helpers', () => {
  it('reads picked addresses as places and drops broken or repeated ones', () => {
    expect(placeFromAddress({ text: 'Bahnhofstrasse 1, Zürich', place: { street: 'Bahnhofstrasse', city: 'Zürich', latitude: 47.37, longitude: 8.54 } as never })).toMatchObject({ name: 'Zürich' })
    expect(placeFromAddress({ text: 'Zürich HB', place: { name: 'Zürich HB', city: 'Zürich', latitude: 47.378, longitude: 8.54 } })).toMatchObject({ name: 'Zürich HB' })
    expect(placeFromAddress({ text: 'typed only' })).toBeNull()
    expect(savedPlaces([zurich, { ...zurich, name: 'Same spot' }, { name: '', latitude: 1, longitude: 2 }, { name: 'X', latitude: 91, longitude: 0 }, tokyo])).toEqual([zurich, tokyo])
  })
  it('projects, centres and zooms the map', () => {
    expect(project(0, 0, 0)).toEqual({ x: 128, y: 128 })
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
