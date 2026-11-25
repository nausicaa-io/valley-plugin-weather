import type { AddressValue, ValleyPluginApi } from '@valley/plugin-sdk'
import { placeFromAddress, samePlace, savedPlace, savedPlaces, type Place } from './weather'

/**
 * The home place and the saved places, kept in the plugin settings `home` and `places`.
 * A place is picked from the app's address search (`api.ui.pickAddress`): a list of suggestions
 * to click, with a small map; typed text without a pick is looked up with Open-Meteo's geocoding.
 */
export function readHome(api: ValleyPluginApi): Place | null { return savedPlace(api.settings.get().home) }
export function readPlaces(api: ValleyPluginApi): Place[] { return savedPlaces(api.settings.get().places) }

/** The saved places in their order (dragged in the sidebar); a home place missing from them comes first. */
export function allPlaces(api: ValleyPluginApi): Place[] {
  const home = readHome(api), places = readPlaces(api)
  return home && !places.some(place => samePlace(place, home)) ? [home, ...places] : places
}

/** Saves every place in a new order (the sidebar's drag and drop); the home place joins the list if it was missing. */
export async function reorderPlaces(api: ValleyPluginApi, order: Place[]): Promise<void> { await savePlaces(api, order) }

export async function savePlaces(api: ValleyPluginApi, places: Place[]): Promise<void> { await api.settings.set('places', places) }
export async function setHome(api: ValleyPluginApi, place: Place | null): Promise<void> { await api.settings.set('home', place) }

/** Adds a place at the end; a place already saved stays where it is. */
export async function addPlace(api: ValleyPluginApi, place: Place): Promise<void> {
  const places = readPlaces(api)
  if (!places.some(other => samePlace(other, place))) await savePlaces(api, [...places, place])
}
export async function removePlace(api: ValleyPluginApi, place: Place): Promise<void> {
  await savePlaces(api, readPlaces(api).filter(other => !samePlace(other, place)))
  const home = readHome(api)
  if (home && samePlace(home, place)) await setHome(api, null)
}

/** A typed or picked address as a weather place; typed text goes through Open-Meteo's geocoding. */
export async function resolvePlace(api: ValleyPluginApi, value: AddressValue | null): Promise<Place | null> {
  if (!value) return null
  const picked = placeFromAddress(value)
  if (picked) return picked
  const query = value.text.trim()
  if (!query) return null
  const found = await api.backend.call<Place | null>('geocode', { query: query.slice(0, 100), language: api.ui.language() })
  if (!found) throw new Error('fence.noPlace')
  // The spelling typed stays when it names the same place ("Zürich", not the geocoder's "Zurich").
  const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return fold(found.name) === fold(query) ? { ...found, name: query } : found
}

/** Opens the address search at `target` and resolves the chosen place, or null when closed. */
export async function pickPlace(api: ValleyPluginApi, target: Parameters<ValleyPluginApi['ui']['pickAddress']>[1], t: (key: string) => string): Promise<Place | null> {
  const home = readHome(api)
  const value = await api.ui.pickAddress({ placeholder: t('panel.add'), ariaLabel: t('panel.add'), preview: true, ...(home ? { bias: { latitude: home.latitude, longitude: home.longitude } } : {}) }, target)
  return resolvePlace(api, value)
}
