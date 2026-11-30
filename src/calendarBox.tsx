/**
 * `weather.calendarBox` (30 Nov): Weather's view in Calendar's right-sidebar plugin slot
 * (`calendar.rightSidebar.monthAgenda`, SDK 8.10 `api.ui.registerSlotView`), the first item of the day list under the month grid, only in Calendar's Month view.
 * It follows the day selected in the grid (`context.data.date`): on today the main place's current sky and temperature,
 * on a later day that day's forecast (its sky and high), each with the day's high and low and its rain (chance and
 * amount), leaving out whatever Open-Meteo did not send. A click opens the main place's Weather page; hovering credits
 * Open-Meteo. No data, no box: without a main place, while loading, after a failed request, or for a day the forecast does
 * not cover (past days, beyond 16 days) it renders nothing, and the slot takes no space. Forecasts come from the shared store.
 */
import type { PluginSlotContext, ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext } from './fence'
import { forecastStore } from './forecasts'
import { DROP, UMBRELLA, glyphShapes } from './icons'
import { openWeatherPage } from './page'
import { precipitation, temperature, unitChoice, weatherCode, weekday, type Forecast } from './weather'

export const CALENDAR_SLOT = 'calendar.rightSidebar.monthAgenda'

const FILL = 'color-mix(in srgb, var(--title-color) 4%, transparent)'
const HOVER = 'color-mix(in srgb, var(--title-color) 7%, transparent)'
const BASE = 'var(--background-color, var(--container-color))'

export const CALENDAR_BOX_CSS = `
.weather-calendar-slot { container-type: inline-size; }
.weather-calendar-box { display: grid; grid-template-columns: max-content max-content minmax(0, 1fr); align-items: center; column-gap: 10px; row-gap: 6px; width: 100%; box-sizing: border-box; margin: 0; padding: 8px 10px; border: 1px solid var(--border-light); border-radius: 6px; background: ${FILL}; color: var(--text-color); font: inherit; text-align: left; cursor: pointer; transition: background-color 120ms ease-out; --weather-mask-bg: color-mix(in srgb, var(--title-color) 4%, ${BASE}); }
.weather-calendar-box:hover { background: ${HOVER}; --weather-mask-bg: color-mix(in srgb, var(--title-color) 7%, ${BASE}); }
.weather-calendar-box:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
.weather-calendar-temp { display: grid; gap: 3px; justify-items: start; font-variant-numeric: tabular-nums; white-space: nowrap; }
.weather-calendar-temp b { font-size: 1.35rem; line-height: 1; font-weight: 400; color: var(--title-color); }
.weather-calendar-temp span { color: var(--text-secondary); font-size: var(--smaller-font-size); line-height: 1; }
.weather-calendar-name { display: grid; gap: 1px; min-width: 0; }
.weather-calendar-name b { font-weight: 600; color: var(--title-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.weather-calendar-name span { color: var(--text-secondary); font-size: var(--smaller-font-size); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
.weather-calendar-rain { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; color: var(--text-secondary); font-size: var(--smaller-font-size); font-variant-numeric: tabular-nums; white-space: nowrap; }
.weather-calendar-rain span { display: inline-flex; align-items: center; gap: 3px; }
.weather-calendar-rain .weather-svg { width: 12px; height: 12px; }
/* Rain chance and amount are always one line: beside the place where the box is wide enough, otherwise on their own row. */
@container (min-width: 380px) {
  .weather-calendar-box { grid-template-columns: max-content max-content minmax(0, 1fr) max-content; }
  .weather-calendar-rain { grid-column: auto; justify-content: flex-end; }
}
@media (prefers-reduced-motion: reduce) { .weather-calendar-box { transition: none; } }
`

const REFRESH_MS = 10 * 60_000
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const known = (value: number | null | undefined): value is number => typeof value === 'number' && !Number.isNaN(value)

export function registerWeatherCalendarBox(api: ValleyPluginApi, context: WeatherFenceContext): () => void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, usePreferences } = createWeatherViews(api, context)
  const forecasts = forecastStore(api)

  function CalendarBox({ date }: { date: string | null }): Node | null {
    const { home, appUnits } = usePreferences()
    const ref = React.useRef<HTMLDivElement | null>(null)
    const [forecast, setForecast] = React.useState<Forecast | null>(() => (home && forecasts.peek(home)) ?? null)
    const key = home ? `${home.latitude},${home.longitude}` : ''
    React.useEffect(() => {
      if (!home) { setForecast(null); return }
      let alive = true
      setForecast(forecasts.peek(home) ?? null)
      const view = ref.current?.ownerDocument.defaultView ?? window
      const load = () => {
        if (view.document.visibilityState !== 'visible') return
        forecasts.load(home).then(value => { if (alive) setForecast(value) }, () => { if (alive) setForecast(null) })
      }
      load()
      const timer = view.setInterval(load, REFRESH_MS)
      view.document.addEventListener('visibilitychange', load)
      return () => { alive = false; view.clearInterval(timer); view.document.removeEventListener('visibilitychange', load) }
    }, [key])

    // The anchor stays mounted (0px, empty) while there is nothing to show, so the refresh above keeps its timer.
    const anchor = (child: Node | null) => h('div', { ref, className: 'weather-calendar-slot' }, child)
    if (!home || !forecast) return anchor(null)
    const day = date ? forecast.daily.find(entry => entry.date === date) : forecast.daily[0]
    if (!day) return anchor(null)
    const today = day === forecast.daily[0]
    const units = unitChoice(null, appUnits)
    const now = today ? forecast.current : null
    const code = now && known(now.code) ? now.code : known(day.code) ? day.code : null
    const main = now && known(now.temperature) ? now.temperature : known(day.max) ? day.max : null
    if (code === null && main === null) return anchor(null)
    const sky = code === null ? null : weatherCode(code)
    const value = main === null ? null : temperature(main, units.temperature)
    const range = known(day.max) && known(day.min) ? `${temperature(day.max, units.temperature)} / ${temperature(day.min, units.temperature)}` : null
    const chance = known(day.precipitationProbability) ? `${day.precipitationProbability} %` : null
    const amount = known(day.precipitation) ? precipitation(day.precipitation, units.precipitation) : null
    const condition = sky ? t(sky.key) : ''
    const title = [home.name, today ? '' : weekday(day.date, api.ui.language()), condition, value, range, chance && `${t('details.rainChance')} ${chance}`, amount && `${t('details.precipitation')} ${amount}`, t('attribution')].filter(Boolean).join(' · ')

    return anchor(h('button', {
      type: 'button', className: 'weather-calendar-box', title, 'aria-label': `${t('menu.openPage')}: ${title}`,
      onClick: (event: MouseEvent) => openWeatherPage(api, home, api.ui.hasModKey(event)),
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openWeatherPage(api, home, true) } }
    },
    h(Icon, { shapes: glyphShapes(sky?.glyph ?? 'cloudy', now?.isDay ?? true), size: 26 }),
    h('span', { className: 'weather-calendar-temp' }, h('b', null, value ?? ''), range ? h('span', null, range) : null),
    h('span', { className: 'weather-calendar-name' }, h('b', null, home.name), condition ? h('span', null, condition) : null),
    chance || amount ? h('span', { className: 'weather-calendar-rain' },
      chance ? h('span', { title: t('details.rainChance') }, h(Icon, { shapes: UMBRELLA, size: 12 }), chance) : null,
      amount ? h('span', { title: t('details.precipitation') }, h(Icon, { shapes: DROP, size: 12 }), amount) : null) : null))
  }

  const dateOf = (context: PluginSlotContext | undefined): string | null => typeof context?.data?.date === 'string' && ISO_DAY.test(context.data.date) ? context.data.date : null
  function SlotView({ context }: { context: PluginSlotContext }): Node {
    return h(CalendarBox, { date: dateOf(context) })
  }
  // A host before SDK 8.10 has no slot views; the rest of Weather works there without the box.
  if (typeof api.ui.registerSlotView !== 'function') return () => {}
  return api.ui.registerSlotView(CALENDAR_SLOT, SlotView, { id: 'weather.calendarBox' })
}
