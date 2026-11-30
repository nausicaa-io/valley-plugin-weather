/**
 * `weather.settings`: how the weather is shown, drawn like Map's Measurements section. Metric or imperial
 * for every weather value at once, then temperature, wind, precipitation and pressure one by one. The
 * choices are the app's shared units (`api.sharedState.patchUnits`), so Map, notes and Settings → Preferences
 * read the same ones (`.valley/data/units.json`). Above them the Main place (30 Nov, on request): the place the footer chip
 * and the right sidebar show, the plugin setting `home`, chosen from the saved places in a dropdown (30 Nov: "not an input but
 * rather a dropdown of all the things in the list"), with None to clear it. Places are added and managed in the sidebar, not here.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { IMPERIAL_UNITS, METRIC_UNITS, normalizeUnits, PRECIPITATION_UNITS, PRESSURE_UNITS, TEMPERATURE_UNITS, WIND_UNITS, type ValleyUnits } from '@valley/plugin-sdk/units'
import type { WeatherFenceContext } from './fence'
import { allPlaces, readHome, setHome } from './places'
import { placeDetails, skyKey } from './weather'

export const SETTINGS_CSS = `
.weather-settings-note { margin-top: 4px; color: var(--tint-red-text, var(--text-secondary)); font-size: var(--small-font-size); }
`

type WeatherUnitKey = 'temperature' | 'wind' | 'precipitation' | 'pressure'
const ROWS: [WeatherUnitKey, readonly string[]][] = [['temperature', TEMPERATURE_UNITS], ['wind', WIND_UNITS], ['precipitation', PRECIPITATION_UNITS], ['pressure', PRESSURE_UNITS]]
const KEYS = ROWS.map(([key]) => key)
const LABELS: Record<string, string> = { c: '°C', f: '°F', k: 'K', kmh: 'km/h', ms: 'm/s', fts: 'ft/s', mph: 'mph', kn: 'kn', mm: 'mm', in: 'in', hpa: 'hPa', bar: 'bar', inhg: 'inHg', psi: 'psi' }
const pick = (units: ValleyUnits): Partial<ValleyUnits> => Object.fromEntries(KEYS.map(key => [key, units[key]]))

/** Metric or imperial when every weather unit matches that system, else custom. */
function unitSystem(units: ValleyUnits): 'metric' | 'imperial' | 'custom' {
  if (KEYS.every(key => units[key] === METRIC_UNITS[key])) return 'metric'
  if (KEYS.every(key => units[key] === IMPERIAL_UNITS[key])) return 'imperial'
  return 'custom'
}

export function registerWeatherSettings(api: ValleyPluginApi, { t }: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>

  function MainPlace(): Node {
    const { Section, Row, SelectField } = api.ui.settings
    const read = () => ({ home: readHome(api), places: allPlaces(api) })
    const [state, setState] = React.useState(read)
    const [error, setError] = React.useState(false)
    React.useEffect(() => api.settings.subscribe(() => setState(read())), [])
    const { home, places } = state
    // Two saved places of one name are told apart by their region.
    const label = (place: (typeof places)[number]) => places.some(other => other !== place && other.name === place.name) ? [place.name, placeDetails(place)].filter(Boolean).join(' · ') : place.name
    const choose = async (value: string) => {
      setError(false)
      try { await setHome(api, places.find(place => skyKey(place) === value) ?? null) } catch { setError(true) }
    }
    return h(Section, { title: t('settings.home.title') },
      h(Row, { title: t('settings.home.row'), description: t(places.length ? 'settings.home.description' : 'settings.home.empty') },
        h(SelectField, {
          value: home ? skyKey(home) : '', ariaLabel: t('settings.home.title'),
          options: [{ value: '', label: t('settings.home.none') }, ...places.map(place => ({ value: skyKey(place), label: label(place) }))],
          onChange: (value: string) => void choose(value)
        })),
      error ? h('p', { className: 'weather-settings-note', role: 'alert' }, t('settings.home.saveError')) : null)
  }

  function Units(): Node {
    const { Section, Row, SelectField } = api.ui.settings
    const read = () => normalizeUnits(api.settings.core.get('units'), METRIC_UNITS)
    const [units, setUnits] = React.useState(read)
    const [error, setError] = React.useState(false)
    React.useEffect(() => api.settings.core.subscribe(() => setUnits(read())), [])
    const save = async (patch: Partial<ValleyUnits>) => {
      setUnits(current => ({ ...current, ...patch }))
      try { setError(!await api.sharedState.patchUnits(patch)) } catch { setError(true) }
    }
    const system = unitSystem(units)
    return h(Section, { title: t('settings.units.title') },
      h(Row, { title: t('settings.units.system'), description: t('settings.units.description') },
        h(SelectField, {
          value: system, ariaLabel: t('settings.units.system'),
          options: [{ value: 'metric', label: t('settings.units.metric') }, { value: 'imperial', label: t('settings.units.imperial') }, ...(system === 'custom' ? [{ value: 'custom', label: t('settings.units.custom') }] : [])],
          onChange: (value: string) => { if (value === 'metric' || value === 'imperial') void save(pick(value === 'metric' ? METRIC_UNITS : IMPERIAL_UNITS)) }
        })),
      ...ROWS.map(([key, choices]) => h(Row, { key, title: t(`settings.units.${key}`) },
        h(SelectField, {
          value: units[key], ariaLabel: t(`settings.units.${key}`),
          options: choices.map(value => ({ value, label: value === 'bft' ? t('settings.units.beaufort') : LABELS[value] ?? value })),
          onChange: (value: string) => void save({ [key]: value } as Partial<ValleyUnits>)
        }))),
      error ? h('p', { className: 'weather-settings-note', role: 'alert' }, t('settings.units.saveError')) : null)
  }

  const Settings = (): Node => h(React.Fragment, null, h(MainPlace), h(Units))

  api.registerView('weather.settings', Settings)
}
