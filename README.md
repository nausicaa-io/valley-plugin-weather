# Weather for Valley

Current weather, an hourly strip and daily forecasts in your notes, from the free [Open-Meteo](https://open-meteo.com/) API. No account, token or API key is needed.

## Places

Places are chosen with the app's address search: type a city or address and click one of the suggestions (with a small map); text typed without a pick is looked up with Open-Meteo's geocoding. The first place becomes the main place. Settings → Weather holds the main place (a dropdown of your saved places, or None) and the units; places are added and managed in the sidebar.

## Sidebars

- Left sidebar (its own Icon Rail icon): a full-width list of every place with the sky, the temperature and today's high and low, in your order (drag a row to move it); a click opens the place on the Weather page (⌘ or middle click: a new tab), and the place of the focused Weather tab is selected. The search field under the title adds a place: while you type, the places make room for address suggestions in the sidebar itself; click one, or pick it with ↑/↓ and press Enter or the + beside the field; Escape goes back. The header's corner button opens the Weather page. Right-click a place to open it on the Weather page, set it as the main place, move it, copy a code block for it, or remove it.
- Right sidebar: opens on the main place, so the weather is there from the start; a click on the place name shows the same place list as the left sidebar to switch to another place or add one, and its corner button opens the Weather page. Without a main place it asks for one. To have it open with the app, keep Weather in Settings → Appearance → Plugin startup.

## Page

The Weather page (from either sidebar) shows one place in full; its tab is named after the place and its icon shows the current sky. The first bar names the place. Below: the current conditions beside wind, gusts, humidity, precipitation, pressure, today's chance of rain, the UV index now and today's highest, each with its WHO band (Low, Moderate, High, Very high, Extreme), sunrise and sunset; the next 48 hours as a strip and a chart (temperature, feels-like, chance of precipitation; hovering shows each hour's values with its UV index); the weather map with every place as a pin and an Open-Meteo layer of temperature, precipitation, wind or cloud cover over the shown area, now and for each of the next 24 hours (move the time slider or press Play to watch the forecast) (drag to pan, + and − or a pinch to zoom; a pin selects its place; the pin button under + and − hides or shows your places); and the next 16 days as a chart and a list. The page adapts down to phone widths.

## Footer

A permanent footer chip (beside the clock by default; move or hide it like any footer item) shows the main place's sky and temperature; hover it to see the place, click it to open its Weather page. Without a main place it shows a muted "–°" whose click opens Settings → Weather.

## Bookmarks

A Weather tab can be saved with Save bookmark in its tab menu. The bookmark is named after the place, shows its region, and reopens that place's Weather page.

## Calendar

Calendar's right sidebar, in its Month view only, shows a small Weather box at the top of the selected day's list, under the month grid (it scrolls with the list), for the day selected in the grid: on today the main place's current sky and temperature, on a later day that day's forecast, each with the day's high and low and its rain (chance of precipitation and amount, with a snowflake instead of the drop on a snowy day; whatever Open-Meteo did not send is left out). In a narrow sidebar high / low, conditions and rain share one line under the temperature and place; in a sidebar 380px or wider the rain chance and amount stand in a column on the right. Selecting another day changes the box. Hover it for the Open-Meteo credit, click it to open the main place's Weather page (⌘ or middle click: a new tab). No data, no box: without a main place, while the forecast loads, after a failed request and for days the forecast does not cover (past days, more than 16 days ahead) nothing is shown and the day list moves up. It reaches Calendar through Calendar's plugin slot `calendar.rightSidebar.monthAgenda` (SDK 8.10 `api.ui.registerSlotView`) and is drawn by Weather itself; it uses the same forecast as the footer chip, so it asks no extra request. It needs Valley with SDK 8.10 and Calendar 3.3.48 or later.

The footer details and the Properties Info of a Weather page can show the conditions, every current value, sunrise, sunset and daylight, the place with its coordinates, elevation and time zone, when it was updated, the map layer and the data sources (Open-Meteo, OpenStreetMap); in the footer each value has its icon in front, so it is clear what it shows. Settings → Metadata lists Weather's sources, saved places, main place and units.

## Code block

A `weather` code block shows the weather of a place:

````markdown
```weather
location: Zürich
```

```weather
location: Tokyo
view: hourly
hours: 12
```

```weather
name: Matterhorn summit
latitude: 45.9763
longitude: 7.6586
view: current
```
````

| Key | Value |
| --- | --- |
| `location` | A place name, found with the Open-Meteo geocoding API (first match, in the app language). Also `city` or `place`. |
| `latitude`, `longitude` | Both, instead of `location` (also `lat`, `lon`). |
| `view` | `forecast` (default: now, the next hours and the days), `current`, `hourly` or `daily`; the small blocks `chip` (one line in the text), `mini`, `week`, `rain`, `sun`, `wind` and `uv`; or `map`. |
| `layer` | For `map`: `temperature` (default), `precipitation`, `wind`, `cloud` or `none`. |
| `days` | 1–16 days, default 7. |
| `hours` | 1–48 hours from the current one, default 24. |
| `name` | A title shown instead of the place name. |
| `units` | `metric` or `imperial`; otherwise the app's Settings → Preferences → Units (temperature, wind, precipitation, pressure). |

A block without a location uses the main place. The block refreshes every 15 minutes while its note is shown. Times are the local time of the place, in the app's time format; the header names the place's time zone when it differs from the computer's.

## Data

- Forecast: `api.open-meteo.com/v1/forecast` with `timezone=auto`, always in metric units; the plugin converts to the chosen units.
- Places: the app's address search (`api.ui.pickAddress`, `api.ui.settings.AddressField`; `addressSearch` permission), and `geocoding-api.open-meteo.com/v1/search` for typed text and code blocks.
- Map tiles: `tile.openstreetmap.org`, read by the backend with a User-Agent naming the plugin, credited "© OpenStreetMap contributors"; Dark dims the same tiles.

The package may reach only these three hosts. Each place's forecast is asked once at its full size (16 days, 48 hours) and kept in memory for 10 minutes, shared by every view; map tiles are kept up to a few megabytes and the weather layer for 15 minutes per area; places stay in the plugin cache for 30 days (a place that was not found for one day). Weather codes are the WMO interpretation codes Open-Meteo documents. Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); every block credits it. The free API is for non-commercial use within its fair-use limits; when it answers with a rate limit, the block says so.

## Development

Node 24.19.0 and npm 11.17.0. Run `npm ci`, then `npm run check` (tests, typecheck, lint, build). SDK, testkit and build tools are vendored in `vendor/`; `build.mjs` keeps unused SDK interop contracts out of the bundle. The weather glyphs in `src/icons.ts` are drawn for this plugin.

## License

MIT
