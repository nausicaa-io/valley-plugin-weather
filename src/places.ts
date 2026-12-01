import type { AddressValue, ValleyPluginApi } from '@valley/plugin-sdk'
import { placeFromAddress, samePlace, savedPlace, savedPlaces, type Place } from './weather'

/**
 * The home place and the saved places, kept in the plugin settings `home` and `places`.
 * A place is picked from the app's address search; typed text without a pick is looked up with Open-Meteo's geocoding.
 */
export function readHome(api: ValleyPluginApi): Place | null { return savedPlace(api.settings.get().home) }
export function readPlaces(api: ValleyPluginApi): Place[] { return savedPlaces(api.settings.get().places) }

const read = new WeakMap<ValleyPluginApi, { home: unknown; places: unknown; value: Place[] }>()
/**
 * The saved places in their order (dragged in the sidebar); a home place missing from them comes first. The same
 * objects come back until the settings change, so rows and pins drawn from them are not drawn again for nothing.
 */
export function allPlaces(api: ValleyPluginApi): Place[] {
  const settings = api.settings.get(), last = read.get(api)
  if (last && last.home === settings.home && last.places === settings.places) return last.value
  const home = readHome(api), places = readPlaces(api)
  const value = home && !places.some(place => samePlace(place, home)) ? [home, ...places] : places
  read.set(api, { home: settings.home, places: settings.places, value })
  return value
}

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

const LOOKUP_MS = 86_400_000
const MAX_LOOKUPS = 100
/**
 * Open-Meteo's geocoding answer for a typed name, shared by every view: one backend call per name and language, deduplicated
 * while it runs and kept a day (the backend keeps it longer), the least recently used name dropped beyond a hundred; a
 * failed call is not kept.
 */
export function geocodePlace(api: ValleyPluginApi, query: string, language: string): Promise<Place | null> {
  const lookups = api.runtime.getOrCreate('weather.geocode', () => new Map<string, { at: number; value: Promise<Place | null> }>())
  const key = `${language.slice(0, 2).toLowerCase()}:${query.trim().toLowerCase()}`
  const hit = lookups.get(key)
  lookups.delete(key)
  if (hit && Date.now() - hit.at < LOOKUP_MS) { lookups.set(key, hit); return hit.value }
  const entry = { at: Date.now(), value: api.backend.call<Place | null>('geocode', { query, language }) }
  entry.value.catch(() => { if (lookups.get(key) === entry) lookups.delete(key) })
  lookups.set(key, entry)
  while (lookups.size > MAX_LOOKUPS) lookups.delete(lookups.keys().next().value!)
  return entry.value
}

/** A typed or picked address as a weather place; typed text goes through Open-Meteo's geocoding. */
export async function resolvePlace(api: ValleyPluginApi, value: AddressValue | null): Promise<Place | null> {
  if (!value) return null
  const picked = placeFromAddress(value)
  if (picked) return picked
  const query = value.text.trim()
  if (!query) return null
  const found = await geocodePlace(api, query.slice(0, 100), api.ui.language())
  if (!found) throw new Error('fence.noPlace')
  // The spelling typed stays when it names the same place ("Zürich", not the geocoder's "Zurich").
  const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return fold(found.name) === fold(query) ? { ...found, name: query } : found
}
