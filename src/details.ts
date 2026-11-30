/**
 * What Weather tells the rest of the app about itself (25 Nov):
 * - the footer details and the Properties Info of a Weather page (`WORKSPACE_DETAILS_V1`): the place,
 *   its coordinates, elevation and time zone, the current values, the sun, the map layer and the sources;
 * - Settings → Metadata (`PLUGIN_METADATA_V1`): the data sources, the saved places, the home place and the units.
 * Only what Open-Meteo answered is shown; a value it lacks is left out. Every detail carries its icon (30 Nov), drawn by
 * the footer before the value so the value says what it is; Conditions shows the current sky.
 */
import { PLUGIN_METADATA_V1, WORKSPACE_DETAILS_V1, type UiVisual, type ValleyPluginApi, type WorkspaceDetailItem, type WorkspaceDetailsContext, type WorkspaceDetailsSnapshot } from '@valley/plugin-sdk'
import { CLOCK, DROP, GAUGE, GLOBE, LAYERS, MAP, MOUNTAIN, PIN, REFRESH, SUNRISE, SUNSET, TARGET, THERMOMETER, UMBRELLA, WIND, glyphIconSrc, glyphShapes, shapesIconSrc, type Shape } from './icons'
import { allPlaces, readHome } from './places'
import { clockTime, compass, placeDetails, precipitation, pressure, temperature, unitChoice, uvIndex, weatherCode, wind, type Forecast, type Place } from './weather'

/** What one open Weather page shows, published by the page for its tab. */
export interface PageDetails { place: Place; forecast: Forecast | null; layer: string }

const pages = new Map<string, PageDetails>()
const listeners = new Set<() => void>()
const emit = () => { for (const listener of [...listeners]) listener() }

/** The page publishes its place, forecast and map layer; `null` when it closes. */
export function publishPageDetails(instanceId: string | undefined, details: PageDetails | null): void {
  const id = instanceId ?? ''
  if (details) pages.set(id, details); else if (!pages.delete(id)) return
  emit()
}

const DETAIL_IDS = ['condition', 'temperature', 'feelsLike', 'highLow', 'wind', 'gusts', 'humidity', 'precipitation', 'rainChance', 'pressure', 'uv', 'uvMax', 'sunrise', 'sunset', 'daylight', 'place', 'region', 'coordinates', 'elevation', 'timezone', 'updated', 'layer', 'source', 'mapData'] as const

const LABELS: Record<(typeof DETAIL_IDS)[number], string> = {
  condition: 'Conditions', temperature: 'Temperature', feelsLike: 'Feels like', highLow: 'High / low', wind: 'Wind', gusts: 'Gusts',
  humidity: 'Humidity', precipitation: 'Precipitation', rainChance: 'Chance of precipitation', pressure: 'Pressure', uv: 'UV index', uvMax: 'Highest UV today',
  sunrise: 'Sunrise', sunset: 'Sunset', daylight: 'Daylight', place: 'Place', region: 'Region', coordinates: 'Coordinates',
  elevation: 'Elevation', timezone: 'Time zone', updated: 'Updated', layer: 'Map layer', source: 'Weather data', mapData: 'Map data'
}

const SUN = glyphShapes('clear', true)
const ICONS: Record<(typeof DETAIL_IDS)[number], Shape[]> = {
  condition: glyphShapes('cloudy', true), temperature: THERMOMETER, feelsLike: THERMOMETER, highLow: THERMOMETER, wind: WIND, gusts: WIND,
  humidity: DROP, precipitation: glyphShapes('rain', true), rainChance: UMBRELLA, pressure: GAUGE, uv: SUN, uvMax: SUN,
  sunrise: SUNRISE, sunset: SUNSET, daylight: SUN, place: PIN, region: GLOBE, coordinates: TARGET,
  elevation: MOUNTAIN, timezone: CLOCK, updated: REFRESH, layer: LAYERS, source: glyphShapes('partly', true), mapData: MAP
}
const icon = (src: string): UiVisual => ({ kind: 'icon', src }) as UiVisual
const VISUALS = Object.fromEntries(DETAIL_IDS.map(id => [id, icon(shapesIconSrc(ICONS[id]))])) as Record<string, UiVisual>

/** Hours and minutes between two local times of one day ("9 h 12 min"). */
export function daylight(sunrise: string, sunset: string): string {
  const minutes = (time: string) => { const match = /T(\d{2}):(\d{2})/.exec(time); return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN }
  const span = minutes(sunset) - minutes(sunrise)
  return Number.isFinite(span) && span > 0 ? `${Math.floor(span / 60)} h ${String(span % 60).padStart(2, '0')} min` : ''
}

export function registerWeatherDetails(api: ValleyPluginApi, t: (key: string) => string): () => void {
  const items: WorkspaceDetailItem[] = DETAIL_IDS.map(id => ({ id, label: LABELS[id], labelKey: `details.${id}`, kind: 'text' }))
  const snapshot = (context: WorkspaceDetailsContext): WorkspaceDetailsSnapshot => {
    const page = pages.get(context?.instanceId ?? '') ?? (pages.size === 1 ? [...pages.values()][0] : undefined)
    if (!page) return { items: {} }
    const values: WorkspaceDetailsSnapshot['items'] = {}
    const add = (id: string, text: string | null | undefined) => { if (text) values[id] = { text, visual: VISUALS[id] } }
    const units = unitChoice(null, api.settings.core.get('units'))
    const format = api.settings.core.get('timeFormat') === '12h' ? '12h' as const : '24h' as const
    const { place, forecast } = page
    add('place', place.name)
    add('region', placeDetails(place))
    add('coordinates', `${place.latitude.toFixed(4)}°, ${place.longitude.toFixed(4)}°`)
    add('layer', page.layer ? t(`page.layer.${page.layer}`) : '')
    add('source', 'Open-Meteo.com (CC BY 4.0)')
    add('mapData', '© OpenStreetMap contributors')
    if (forecast) {
      const now = forecast.current, today = forecast.daily[0]
      add('condition', t(weatherCode(now.code).key))
      values.condition = { ...values.condition, visual: icon(glyphIconSrc(weatherCode(now.code).glyph, now.isDay)) }
      add('temperature', temperature(now.temperature, units.temperature))
      if (!Number.isNaN(now.apparent)) add('feelsLike', temperature(now.apparent, units.temperature))
      if (today) add('highLow', `${temperature(today.max, units.temperature)} / ${temperature(today.min, units.temperature)}`)
      if (!Number.isNaN(now.wind)) add('wind', `${wind(now.wind, units.wind)} ${t(compass(now.windDirection))}`)
      if (!Number.isNaN(now.gusts)) add('gusts', wind(now.gusts, units.wind))
      if (!Number.isNaN(now.humidity)) add('humidity', `${Math.round(now.humidity)} %`)
      if (!Number.isNaN(now.precipitation)) add('precipitation', precipitation(now.precipitation, units.precipitation))
      if (today?.precipitationProbability !== null && today?.precipitationProbability !== undefined) add('rainChance', `${today.precipitationProbability} %`)
      if (!Number.isNaN(now.pressure)) add('pressure', pressure(now.pressure, units.pressure))
      if (!Number.isNaN(now.uv)) add('uv', uvIndex(now.uv, t))
      if (today?.uvMax !== null && today?.uvMax !== undefined) add('uvMax', uvIndex(today.uvMax, t))
      if (today?.sunrise) add('sunrise', clockTime(today.sunrise, format))
      if (today?.sunset) add('sunset', clockTime(today.sunset, format))
      if (today?.sunrise && today.sunset) add('daylight', daylight(today.sunrise, today.sunset))
      if (forecast.elevation !== null) add('elevation', units.temperature === 'f' ? `${Math.round(forecast.elevation * 3.28084)} ft` : `${Math.round(forecast.elevation)} m`)
      add('timezone', forecast.timezone.replace(/_/g, ' '))
      // Open-Meteo answers in the place's own time; name its city when that is not the computer's zone.
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
      add('updated', `${clockTime(now.time, format)}${forecast.timezone && forecast.timezone !== zone ? ` ${forecast.timezone.split('/').pop()!.replace(/_/g, ' ')}` : ''}`)
    }
    return { items: values }
  }
  const offDetails = api.interop.extensions.provide(WORKSPACE_DETAILS_V1, {
    id: 'weather.details', label: 'Weather', labelKey: 'manifest.name', pluginViews: true, items,
    defaultItems: ['condition', 'temperature', 'updated'], getSnapshot: snapshot,
    subscribe: listener => {
      listeners.add(listener)
      const offSettings = api.settings.core.subscribe(listener)
      return () => { listeners.delete(listener); offSettings() }
    }
  })
  const offMetadata = api.interop.extensions.provide(PLUGIN_METADATA_V1, {
    id: 'weather.metadata', labelKey: 'manifest.name', label: 'Weather',
    facts: () => {
      const home = readHome(api)
      const metric = unitChoice(null, api.settings.core.get('units')).temperature !== 'f'
      return [
        { id: 'weather.source', labelKey: 'metadata.source', label: 'Weather data', value: 'Open-Meteo.com forecast API (CC BY 4.0)' },
        { id: 'weather.geocoding', labelKey: 'metadata.geocoding', label: 'Place names', value: 'Open-Meteo geocoding API' },
        { id: 'weather.search', labelKey: 'metadata.search', label: 'Address search', value: 'Valley address search, © OpenStreetMap contributors' },
        { id: 'weather.tiles', labelKey: 'metadata.tiles', label: 'Map tiles', value: 'tile.openstreetmap.org' },
        { id: 'weather.places', labelKey: 'metadata.places', label: 'Saved places', value: String(allPlaces(api).length) },
        ...(home ? [{ id: 'weather.home', labelKey: 'metadata.home', label: 'Main place', value: home.name }] : []),
        { id: 'weather.units', labelKey: 'metadata.units', label: 'Units', value: t(metric ? 'metadata.metric' : 'metadata.imperial') }
      ]
    }
  })
  return () => { offDetails(); offMetadata(); listeners.clear() }
}
