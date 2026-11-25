import { describe, expect, it } from 'vitest'
import { fireEvent, waitFor } from '@testing-library/react'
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
    expect(config.uiSlots).toEqual({ left_sidebar: 'weather.panel', right_sidebar: 'weather.today', main_workspace: 'weather.page' })
    expect(config.settingsView).toBe('weather.settings')
    expect(config.permissions.addressSearch).toBe(true)
    expect(config.permissions.network.hosts).toEqual(['api.open-meteo.com', 'geocoding-api.open-meteo.com', 'tile.openstreetmap.org'])
    expect(config.settingsSchema.fields.map(field => [field.key, field.settingsVisible])).toEqual([['home', false], ['places', false]])
  })
  it('lists home first, each place with its current weather, and opens a forecast on a click', async () => {
    const { view } = mount({ home: tokyo, places: [zurich, tokyo] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(2))
    await waitFor(() => expect(view.container.textContent).toContain('Slight rain'))
    const rows = view.container.querySelectorAll('.weather-panel-row')
    expect(rows[0].textContent).toContain('Tokyo')
    expect(rows[0].querySelector('[aria-label="Home"]')).not.toBeNull()
    expect(rows[1].textContent).toContain('Zürich')
    expect(rows[1].textContent).toContain('4° / 0°')
    fireEvent.click(rows[1])
    await waitFor(() => expect(view.container.querySelectorAll('.weather-fence-day')).toHaveLength(2))
    fireEvent.click(rows[1])
    expect(view.container.querySelector('.weather-fence')).toBeNull()
  })
  it('says how to add places while there are none', () => {
    const { view } = mount({})
    expect(view.container.textContent).toContain('the first one becomes your home place')
  })
  it('adds the clicked suggestion of the address search, and the first place becomes home', async () => {
    const { view, settings, pick, calls } = mount({})
    pick.mockResolvedValueOnce({ text: 'Bern, Switzerland', place: { city: 'Bern', region: 'Bern', country: 'Switzerland', latitude: 46.95, longitude: 7.45 } })
    fireEvent.click(view.container.querySelector('.weather-add')!)
    await waitFor(() => expect(settings.places).toEqual([{ name: 'Bern', region: 'Bern', country: 'Switzerland', latitude: 46.95, longitude: 7.45 }]))
    expect(settings.home).toEqual(settings.places && (settings.places as unknown[])[0])
    expect(calls.some(call => call[0] === 'geocode')).toBe(false)
    await waitFor(() => expect(view.container.querySelector('.weather-fence')).not.toBeNull())
  })
  it('looks up typed text without a pick and refuses unknown or repeated places', async () => {
    const { view, settings, pick } = mount({ home: zurich, places: [zurich] }, (name, input) => name === 'geocode' ? (input.query === 'Atlantis' ? null : bern) : forecast)
    pick.mockResolvedValueOnce({ text: 'Atlantis' })
    fireEvent.click(view.container.querySelector('.weather-add')!)
    await waitFor(() => expect(view.container.textContent).toContain('No place called'))
    pick.mockResolvedValueOnce({ text: 'Zürich', place: { city: 'Zürich', latitude: 47.371, longitude: 8.551 } })
    fireEvent.click(view.container.querySelector('.weather-add')!)
    await waitFor(() => expect(view.container.textContent).toContain('Zürich is already in the list.'))
    pick.mockResolvedValueOnce({ text: 'Bern' })
    fireEvent.click(view.container.querySelector('.weather-add')!)
    await waitFor(() => expect(settings.places).toEqual([zurich, bern]))
    expect(settings.home).toEqual(zurich)
  })
  it('opens the page, sets home, moves and removes a place from its menu', async () => {
    const { view, settings, menu, openMainTab } = mount({ home: zurich, places: [zurich, bern, tokyo] })
    await waitFor(() => expect(view.container.querySelectorAll('.weather-panel-row')).toHaveLength(3))
    const rows = () => [...view.container.querySelectorAll('.weather-panel-row')]
    menu.mockResolvedValueOnce('page')
    fireEvent.contextMenu(rows()[1])
    await waitFor(() => expect(openMainTab).toHaveBeenCalledWith({ instanceId: 'place:46.9500,7.4500', newTab: false }))
    menu.mockResolvedValueOnce('up')
    fireEvent.contextMenu(rows()[2])
    await waitFor(() => expect(settings.places).toEqual([zurich, tokyo, bern]))
    menu.mockResolvedValueOnce('home')
    fireEvent.contextMenu(rows()[2])
    await waitFor(() => expect(settings.home).toEqual(bern))
    menu.mockResolvedValueOnce('remove')
    fireEvent.contextMenu(rows()[0])
    await waitFor(() => expect(settings.places).toEqual([zurich, tokyo]))
    expect(settings.home).toBeNull()
  })
  it('opens the page on home from the header button', async () => {
    const { view, openMainTab } = mount({ home: tokyo, places: [tokyo] })
    await settle()
    fireEvent.click(view.container.querySelector('.panel-tool-btn')!)
    expect(openMainTab).toHaveBeenCalledWith({ instanceId: 'place:35.6900,139.6900', newTab: false })
  })
})
