# Weather plugin

- Weather data comes only from Open-Meteo: the forecast API (`api.open-meteo.com`) and the geocoding API (`geocoding-api.open-meteo.com`); map tiles only from `tile.openstreetmap.org`. `permissions.network.hosts` holds exactly these three. No API key, no other weather source and no scraped pages.
- Places are picked with the SDK address search (`api.ui.pickAddress`, `api.ui.settings.AddressField`), never a plugin-drawn suggestion list; typed text without a pick falls back to Open-Meteo geocoding and keeps the typed spelling when it names the same place. Saved places are objects with coordinates (`home`, `places`); Settings text fields are never schema `text` fields (they were slow to type in).
- Surfaces: left sidebar `weather.panel` (Icon Rail), right sidebar `weather.today` (opens on the home place), main workspace `weather.page` (`place:<lat>,<lon>` instances; map and SVG charts drawn by the plugin), `weather.settings`.
- Ask Open-Meteo in metric units with `timezone=auto` and convert in the view (`src/weather.ts`), so one cached answer serves every unit choice. Units follow the app's `units` preference unless the block sets `units`.
- Show only what Open-Meteo supplies; never invent alerts, radar, air quality or values the answer lacks. Every block credits "Weather data by Open-Meteo.com" (CC BY 4.0).
- Weather glyphs are drawn for this plugin (`src/icons.ts`) and follow the theme through `currentColor`; never copy another app's weather icons.
- Network requests run only in the backend (`src/backend/index.ts`); the UI asks through `api.backend.call('geocode' | 'forecast')`. Refresh timers bind to the block's own document window and run only while the block is connected and visible.
- Keep the five catalogs (en, de, es, fr, zh-CN) on the same keys; a test pins them, every WMO code and every error key.
