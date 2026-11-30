import type { ValleyPluginApi, ValleyPluginModule } from '@valley/plugin-sdk'
import { CALENDAR_BOX_CSS, registerWeatherCalendarBox } from './calendarBox'
import { CHART_CSS } from './charts'
import { FENCE_CSS, registerWeatherFence } from './fence'
import { FOOTER_CSS, registerWeatherFooter } from './footer'
import { MAP_CSS } from './map'
import { PAGE_CSS, registerWeatherPage } from './page'
import { registerWeatherDetails } from './details'
import { PANEL_CSS, registerWeatherPanel } from './panel'
import { SETTINGS_CSS, registerWeatherSettings } from './settings'
import { SIDEBAR_CSS, registerWeatherSidebar } from './sidebar'
import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import zh from '../locales/zh-CN.json'

/**
 * Weather: a ` ```weather ` code block, a left-sidebar panel (its Icon Rail entry), a right-sidebar
 * view that opens on the main place, a page with a map and charts, a footer chip and a box in Calendar's right sidebar with
 * the main place's weather, and a Settings page.
 */
export function register(api: ValleyPluginApi) {
  const offCatalogs = api.ui.registerCatalogs({ en, de, es, fr, 'zh-CN': zh })
  const t = (key: string) => { const result = api.ui.t(key); return result === key ? (en as Record<string, string>)[key] ?? key : result }
  const style = document.createElement('style')
  style.id = 'weather-styles'
  style.textContent = FENCE_CSS + PANEL_CSS + SIDEBAR_CSS + PAGE_CSS + MAP_CSS + CHART_CSS + SETTINGS_CSS + FOOTER_CSS + CALENDAR_BOX_CSS
  document.getElementById(style.id)?.remove()
  document.head.appendChild(style)
  const offFence = registerWeatherFence(api, { t })
  registerWeatherPanel(api, { t })
  registerWeatherSidebar(api, { t })
  const offPage = registerWeatherPage(api, { t })
  const offDetails = registerWeatherDetails(api, t)
  registerWeatherSettings(api, { t })
  registerWeatherFooter(api, { t })
  const offCalendarBox = registerWeatherCalendarBox(api, { t })
  return () => { offFence(); offPage(); offDetails(); offCalendarBox(); offCatalogs(); style.remove() }
}
const plugin: ValleyPluginModule = { register }
export default plugin
