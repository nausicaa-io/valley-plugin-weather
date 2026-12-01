/**
 * `weather.footer` (30 Nov): the permanent footer chip, beside the clock by default. It shows the main place's current
 * sky glyph and temperature; hovering names the place (and its region and the conditions); a click opens its Weather
 * page. Without a main place it shows a muted placeholder (an empty cloud and "–°") whose click opens Settings → Weather,
 * where the main place is chosen. The forecast comes from the shared store, so the chip asks no extra request.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { createWeatherViews, type WeatherFenceContext } from './fence'
import { glyphShapes } from './icons'
import { openWeatherPage } from './page'
import { placeDetails, temperature, unitChoice, weatherCode } from './weather'

export const FOOTER_CSS = `
.weather-footer { display: inline-flex; align-items: center; gap: 4px; height: var(--footer-control-height, 22px); padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; font-variant-numeric: tabular-nums; }
.weather-footer .weather-svg { width: var(--footer-glyph-size, 14px); height: var(--footer-glyph-size, 14px); --weather-mask-bg: var(--statusbar-bg, var(--container-color)); }
.weather-footer.is-empty { opacity: 0.55; }
`

export function registerWeatherFooter(api: ValleyPluginApi, context: WeatherFenceContext): void {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const { t } = context
  const { Icon, useHomeForecast, usePreferences } = createWeatherViews(api, context)

  function Footer(): Node {
    const { home, appUnits } = usePreferences()
    const ref = React.useRef<HTMLButtonElement | null>(null)
    const forecast = useHomeForecast(home, ref)

    if (!home) {
      return h('button', {
        ref, type: 'button', className: 'status-item weather-footer is-empty', title: t('footer.noPlace'), 'aria-label': t('footer.noPlace'),
        onClick: () => api.workspace.openOwnSettings()
      }, h(Icon, { shapes: glyphShapes('cloudy', true), size: 14 }), h('span', null, '–°'))
    }
    const now = forecast?.current
    const sky = now ? weatherCode(now.code) : null
    const value = now && !Number.isNaN(now.temperature) ? temperature(now.temperature, unitChoice(null, appUnits).temperature) : '–°'
    const title = [home.name, placeDetails(home), sky ? t(sky.key) : ''].filter(Boolean).join(' · ')
    return h('button', {
      ref, type: 'button', className: 'status-item weather-footer', title, 'aria-label': `${title} · ${value}`,
      onClick: (event: MouseEvent) => openWeatherPage(api, home, api.ui.hasModKey(event)),
      onAuxClick: (event: MouseEvent) => { if (event.button === 1) { event.preventDefault(); openWeatherPage(api, home, true) } }
    }, h(Icon, { shapes: glyphShapes(sky?.glyph ?? 'cloudy', now?.isDay ?? true), size: 14 }), h('span', null, value))
  }

  api.registerView('weather.footer', Footer)
}
