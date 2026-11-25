import type { ValleyPluginApi, ValleyPluginModule } from '@valley/plugin-sdk'
import { FENCE_CSS, registerWeatherFence } from './fence'
import { PANEL_CSS, registerWeatherPanel } from './panel'
import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import zh from '../locales/zh-CN.json'

export function register(api: ValleyPluginApi) {
  const offCatalogs = api.ui.registerCatalogs({ en, de, es, fr, 'zh-CN': zh })
  const t = (key: string) => { const result = api.ui.t(key); return result === key ? (en as Record<string, string>)[key] ?? key : result }
  const style = document.createElement('style')
  style.id = 'weather-fence-styles'
  style.textContent = FENCE_CSS + PANEL_CSS
  document.getElementById(style.id)?.remove()
  document.head.appendChild(style)
  const offFence = registerWeatherFence(api, { t })
  registerWeatherPanel(api, { t })
  return () => { offFence(); offCatalogs(); style.remove() }
}
const plugin: ValleyPluginModule = { register }
export default plugin
