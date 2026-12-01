import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, waitFor } from '@testing-library/react'
import { registerWeatherPanel } from '../src/panel'
import config from '../config.json'
import { forecast, harness, place, settle, t } from './harness'

const zurich = place('Zürich'), tokyo = place('Tokyo', 35.69, 139.69), bern = place('Bern', 46.95, 7.45)

function mount(settings: Record<string, unknown>, answers?: Parameters<typeof harness>[1]) {
  const h = harness(settings, answers)
  registerWeatherPanel(h.api, { t })
  return { ...h, view: h.show('weather.panel') }
}

describe('weather sidebar panel', () => {
  it('joins the left sidebar, the right sidebar and the main workspace', () => {
    expect(config.uiSlots).toEqual({ left_sidebar: 'weather.panel', right_sidebar: 'weather.today', main_workspace: 'weather.page', footer: 'weather.footer' })
    expect(config.slotDefaults.footer).toEqual({ side: 'right', order: 75 })
    expect(config.settingsView).toBe('weather.settings')
    expect(config.provides.map(item => item.id)).toEqual(['workspace.surface', 'workspace.bookmark', 'workspace.details', 'metadata.plugin'])
    expect(config.permissions.addressSearch).toBe(true)
    expect(config.permissions.network.hosts).toEqual(['api.open-meteo.com', 'geocoding-api.open-meteo.com', 'tile.openstreetmap.org'])
    expect(config.settingsSchema.fields.map(field => [field.key, field.settingsVisible])).toEqual([['home', false], ['places', false]])
  })
  it('keeps every row in its loaded shape while it loads: skeleton bars on the same lines, then the weather', async () => {
    let release: (value: unknown) => void = () => {}
    const pending = new Promise(resolve => { release = resolve })
    const { view } = mount({ home: zurich, places: [zurich, tokyo] }, () => pending)
    const rows = () => [...view.container.querySelectorAll('.weather-panel-row')]
    expect(rows()).toHaveLength(2)
    for (const row of rows()) {
      expect(row.getAttribute('aria-busy')).toBe('true')
      expect(row.querySelector('.weather-skeleton.glyph')).not.toBeNull()
      expect(row.querySelectorAll('.weather-panel-name .weather-skeleton')).toHaveLength(1)
      expect(row.querySelectorAll('.weather-panel-temp b .weather-skeleton, .weather-panel-temp .weather-panel-range .weather-skeleton')).toHaveLength(2)
    }
    await act(async () => { release(forecast); await pending })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-skeleton')).toHaveLength(0))
    for (const row of rows()) {
      expect(row.getAttribute('aria-busy')).toBeNull()
      expect(row.querySelector('.weather-panel-temp b')!.textContent).toMatch(/°/)
    }
    await settle()
  })
  it('lists the places in their saved order with their current weather, and opens a page on a click', async () => {
    const { view, openMainTab } = mount({ home: tokyo, places: [zurich, tokyo] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2))
    await waitFor(() => expect(view.container.textContent).toContain('Slight rain'))
    const rows = view.container.querySelectorAll('.weather-panel-row')
    expect(rows[0].textContent).toContain('Zürich')
    expect(rows[0].textContent).toContain('4° / 0°')
    expect(rows[1].textContent).toContain('Tokyo')
    expect(rows[1].querySelector('[aria-label="Home"]')).toBeNull()
    fireEvent.click(rows[0])
    expect(openMainTab).toHaveBeenCalledWith({ instanceId: 'place:47.3700,8.5500', title: 'Zürich', newTab: false })
    expect(view.container.querySelector('.weather-fence')).toBeNull()
  })
  it('selects the row of the place whose page is the focused tab', async () => {
    const h = harness({ home: tokyo, places: [zurich, tokyo] })
    const listeners = new Set<() => void>()
    let state = { ...h.api.getState(), activePluginTab: null as null | { pluginId: string; instanceId?: string } }
    h.api.getState = (() => state) as typeof h.api.getState
    h.api.subscribe = ((listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }) as typeof h.api.subscribe
    registerWeatherPanel(h.api, { t })
    const view = h.show('weather.panel')
    await settle()
    expect(view.container.querySelector('.weather-panel-row.active')).toBeNull()
    act(() => { state = { ...state, activePluginTab: { pluginId: h.api.pluginId, instanceId: 'place:47.3700,8.5500' } }; listeners.forEach(listener => listener()) })
    expect(view.container.querySelector('.weather-panel-row.active')!.textContent).toContain('Zürich')
    act(() => { state = { ...state, activePluginTab: { pluginId: h.api.pluginId } }; listeners.forEach(listener => listener()) })
    expect(view.container.querySelector('.weather-panel-row.active')!.textContent).toContain('Tokyo')
    act(() => { state = { ...state, activePluginTab: { pluginId: 'other' } }; listeners.forEach(listener => listener()) })
    expect(view.container.querySelector('.weather-panel-row.active')).toBeNull()
  })
  it('searches inside the sidebar: suggestions replace the places, a click or Enter adds one', async () => {
    const h = harness({ home: zurich, places: [zurich] }, (name, input) => name === 'geocode' ? (input.query === 'Atlantis' ? null : bern) : forecast)
    const search = vi.fn(async (query: string) => ({ status: 'ok', attribution: '© OpenStreetMap contributors', suggestions: query.startsWith('Tok')
      ? [{ id: '1', label: 'Tokyo', detail: 'Japan', text: 'Tokyo, Japan', place: { city: 'Tokyo', country: 'Japan', latitude: 35.69, longitude: 139.69 } }, { id: '2', label: 'Tokushima', detail: 'Japan', text: 'Tokushima, Japan', place: { city: 'Tokushima', country: 'Japan', latitude: 34.07, longitude: 134.55 } }]
      : [] }))
    h.api.address.search = search as unknown as typeof h.api.address.search
    registerWeatherPanel(h.api, { t })
    const view = h.show('weather.panel')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(1))
    const input = view.container.querySelector('.weather-panel-add input') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'To' } })
    expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(0)
    expect(view.container.textContent).toContain('Type at least three letters.')
    fireEvent.change(input, { target: { value: 'Tok' } })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-search-row')).toHaveLength(2))
    expect(search).toHaveBeenCalledWith('Tok', expect.objectContaining({ bias: { latitude: zurich.latitude, longitude: zurich.longitude } }))
    expect(view.container.textContent).toContain('© OpenStreetMap contributors')
    expect(view.container.querySelector('.ui-popover, [popover]')).toBeNull()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(view.container.querySelector('.weather-search-row.highlighted')!.textContent).toContain('Tokushima')
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect((h.settings.places as { name: string }[]).map(place => place.name)).toEqual(['Zürich', 'Tokyo']))
    expect(input.value).toBe('')
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2))
    fireEvent.change(input, { target: { value: 'Tok' } })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-search-row')).toHaveLength(2))
    fireEvent.click(view.container.querySelectorAll('.weather-search-row')[0])
    await waitFor(() => expect(view.container.textContent).toContain('Tokyo is already in the list.'))
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input.value).toBe('')
    expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2)
    await settle()
  })
  it('looks up typed text by name when no address matches, and refuses unknown places', async () => {
    const h = harness({ home: zurich, places: [zurich] }, (name, input) => name === 'geocode' ? (input.query === 'Atlantis' ? null : bern) : forecast)
    h.api.address.search = vi.fn(async () => ({ status: 'ok', attribution: '', suggestions: [] })) as unknown as typeof h.api.address.search
    registerWeatherPanel(h.api, { t })
    const view = h.show('weather.panel')
    const input = view.container.querySelector('.weather-panel-add input') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Atlantis' } })
    await waitFor(() => expect(view.container.textContent).toContain('No address found for “Atlantis”'))
    fireEvent.click(view.container.querySelector('.weather-add')!)
    await waitFor(() => expect(view.container.textContent).toContain('No place called'))
    fireEvent.change(input, { target: { value: 'Bern' } })
    await waitFor(() => expect(view.container.textContent).toContain('No address found for “Bern”'))
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(h.settings.places).toEqual([zurich, bern]))
    expect(h.calls.some(call => call[0] === 'geocode' && call[1].query === 'Bern')).toBe(true)
  })
  it('says how to add places while there are none', () => {
    const { view } = mount({})
    expect(view.container.textContent).toContain('the first one becomes your main place')
    expect(view.container.querySelector('.panel-header .weather-add')).toBeNull()
  })
  it('opens the page, sets home, moves and removes a place from its menu', async () => {
    const { view, settings, menu, openMainTab } = mount({ home: zurich, places: [zurich, bern, tokyo] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(3))
    const rows = () => [...view.container.querySelectorAll('.weather-panel-row')]
    menu.mockResolvedValueOnce('page')
    fireEvent.contextMenu(rows()[1])
    await waitFor(() => expect(openMainTab).toHaveBeenCalledWith({ instanceId: 'place:46.9500,7.4500', title: 'Bern', newTab: false }))
    // Every row has its icon; Open Weather page uses the host's open-page glyph (`--icon-open-in-new`).
    const items = menu.mock.calls[0][0] as { id?: string; icon?: { props: { style?: { mask?: string } } } }[]
    expect(items.filter(item => item.id).every(item => item.icon)).toBe(true)
    expect(items[0].icon!.props.style!.mask).toContain('--icon-open-in-new')
    menu.mockResolvedValueOnce('up')
    fireEvent.contextMenu(rows()[2])
    await waitFor(() => expect(settings.places).toEqual([zurich, tokyo, bern]))
    menu.mockResolvedValueOnce('home')
    fireEvent.contextMenu(rows()[2])
    await waitFor(() => expect(settings.home).toEqual(bern))
    menu.mockResolvedValueOnce('remove')
    fireEvent.contextMenu(rows()[2])
    await waitFor(() => expect(settings.places).toEqual([zurich, tokyo]))
    expect(settings.home).toBeNull()
  })
  it('reorders places by dragging a row, and a drag does not open a page', async () => {
    const { view, settings, openMainTab } = mount({ home: zurich, places: [zurich, bern, tokyo] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(3))
    const list = view.container.querySelector('.weather-panel-list') as HTMLElement
    const rows = [...view.container.querySelectorAll<HTMLElement>('.weather-panel-row')]
    rows.forEach((row, index) => { row.getBoundingClientRect = () => ({ top: index * 50, bottom: index * 50 + 50, height: 50, left: 0, right: 200, width: 200, x: 0, y: index * 50, toJSON: () => ({}) }) })
    fireEvent.pointerDown(rows[0], { button: 0, pointerId: 1, clientY: 10 })
    fireEvent.pointerMove(list, { pointerId: 1, clientY: 140 })
    expect(view.container.querySelector('.weather-panel-drop')).not.toBeNull()
    expect(rows[0].classList.contains('dragged')).toBe(true)
    fireEvent.pointerUp(list, { pointerId: 1, clientY: 140 })
    fireEvent.click(rows[0])
    await waitFor(() => expect(settings.places).toEqual([bern, tokyo, zurich]))
    expect(openMainTab).not.toHaveBeenCalled()
    expect(view.container.querySelector('.weather-panel-drop')).toBeNull()
  })
  it('opens the page on home from the header button', async () => {
    const { view, openMainTab } = mount({ home: tokyo, places: [tokyo] })
    await settle()
    fireEvent.click(view.container.querySelector('.plugin-open-page')!)
    expect(openMainTab).toHaveBeenCalledWith({ instanceId: 'place:35.6900,139.6900', title: 'Tokyo', newTab: false })
  })
})
