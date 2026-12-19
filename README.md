<p align="center">
  <img src="gallery/icon.svg" width="80" height="80" alt="">
</p>

<h1 align="center">Weather</h1>

<p align="center">
  Current weather, forecasts for 48 hours and 16 days, and a weather map for the places you save, in Valley's sidebars, on a page and in your notes. The data comes from Open-Meteo, without an account or API key.
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://img.shields.io/badge/Valley-plugin-4163e4" alt="Valley plugin"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fnausicaa-io%2Fvalley-plugin-weather%2Fmain%2Fmanifest.json&query=%24.version&label=version&color=4163e4" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/nausicaa-io/valley-plugin-weather?color=4163e4" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://github.com/nausicaa-io.png?size=56" width="28" height="28" alt="" align="center"></a>&nbsp;
  A plugin for <a href="https://github.com/valley-app">Valley</a> by <a href="https://github.com/nausicaa-io">nausicaa</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/page.png">
  <img src="gallery/light/page.png" alt="Weather page for Zürich with the current sky, temperature and details, the next 48 hours as icons and a temperature chart, and the saved places with their current weather in the left sidebar">
</picture>

## Your places at a glance

The Weather sidebar lists every place you save with its sky, temperature and today's high and low. A click opens the place on the Weather page: the current conditions with wind, gusts, humidity, pressure, the UV index, sunrise and sunset, and the next 48 hours as a strip of hours and a chart of temperature, feels-like and chance of precipitation. Add a place with **Add a place** at the top of the sidebar, drag places into your order, and right-click one to set it as the main place.

## A map of the next 24 hours

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/map.png">
  <img src="gallery/light/map.png" alt="Weather map around Zürich with the temperature layer, colder over the Alps and warmer to the north, pins for Basel, Zürich and Lucerne, a colour legend and a time bar to play the next 24 hours">
</picture>

The **Weather map** shows your places as pins over a layer of **Temperature**, **Precipitation**, **Wind** or **Clouds** for the shown area. Move the time bar or press **Play the next 24 hours** to watch the forecast change hour by hour; drag to pan and zoom with + and −.

## Sixteen days ahead

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/days.png">
  <img src="gallery/light/days.png" alt="Next 16 days for Zürich as a chart of highs and lows and a list with the sky, chance of precipitation and temperature range for each day, with snow early in the week">
</picture>

**Next 16 days** charts each day's high and low with its precipitation, and lists every day with its sky, chance of precipitation and temperature range.

## Weather in your notes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/note.png">
  <img src="gallery/light/note.png" alt="A note about a trip to Lisbon with a compact weather chip and a forecast block for Lisbon, and the Weather view for Zürich in the right sidebar">
</picture>

A `weather` code block puts the forecast of any place into a note: a one-line chip in the text, the full forecast, the hours, the days, or a small block for rain, sun, wind or the UV index. The right sidebar keeps the main place's weather beside whatever you are working on, and the footer shows its sky and temperature.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/calendar.png">
  <img src="gallery/light/calendar.png" alt="Rain chances for the next 24 hours and the coming week for Lisbon in a note, and Calendar's month view in the right sidebar with a weather box showing snowfall in Zürich on the selected day">
</picture>

In Calendar's month view, the right sidebar shows the main place's weather for the selected day above that day's events and tasks.

## Your data and the network

- **Your places.** Saved places and the main place are kept in the realm's `.valley/plugins/data/weather/config.json`; the units in the realm's shared `.valley/data/units.json`.
- **Network.** Weather connects to three hosts only: `api.open-meteo.com` for forecasts and the map layer, `geocoding-api.open-meteo.com` for place names typed into a code block or the sidebar, and `tile.openstreetmap.org` for the map's base tiles. No account, key or cookie is sent. Place suggestions while you type come from Valley's own address search.
- **Caching.** A forecast is kept in memory for 10 minutes per place, the map layer for 15 minutes per area and map tiles up to a few megabytes; found places are cached for 30 days. Nothing else is stored.
- **Credit.** Weather data by Open-Meteo.com, licensed under CC BY 4.0; every view credits it.

## Settings

Settings → **Weather**:

| Setting | What it does | Default |
| --- | --- | --- |
| **Main place** | The place the footer, the right sidebar, Calendar's box and a code block without a location show. A dropdown of your saved places, or **None**. | The first place you add |
| **Unit system** | **Metric (°C, km/h, mm, hPa)**, **Imperial (°F, mph, in, inHg)** or **Custom**. Shared with Settings → Preferences → Units and Map. | Valley's units |
| **Temperature**, **Wind**, **Precipitation**, **Pressure** | Single units under **Custom**; wind can also be shown in **Beaufort**. | From the unit system |

## Troubleshooting

- **Open-Meteo could not be reached.** The computer is offline or Open-Meteo is down; the views try again on their next refresh.
- **Open-Meteo is receiving too many requests.** The free API limits how often it may be asked; wait a minute. Many code blocks for the same place share one request.
- **No place called "…" was found.** Write the place as Open-Meteo knows it (a city name, optionally with its country), or give `latitude` and `longitude`.
- **Address search is not available right now.** Press Enter to look up the typed name with Open-Meteo's geocoding instead.
- **The footer shows "–°".** No main place is chosen: click the chip, or choose one in Settings → **Weather**.
- **The map shows the weather layer on a plain background.** The OpenStreetMap tiles could not be loaded; Weather retries them after 1, 3 and 8 seconds.

---

## About this repository

This repository owns Weather's interface, backend, dependencies, tests, translations (English, German, Spanish, French and Simplified Chinese) and compiled releases. It uses Valley manifest API 5 and the injected SDK 8 (vendored `@valley/plugin-sdk` and `@valley/plugin-testkit` 8.10.0, `@valley/plugin-tools` 6.1.0). Forecasts, place look-ups and map tiles are fetched by the plugin's backend, which may reach only the three hosts in `config.json`'s `permissions.network.hosts`; place suggestions use the `addressSearch` permission.

This is an external plugin and is not bundled with Valley. An installed copy lives in the realm's `.valley/plugins/packages/github/weather/` (installed from GitHub) or `.valley/plugins/packages/local/weather/` (installed from a local package); its settings stay in `.valley/plugins/data/weather/`.

## Installation

Weather is installed from its GitHub repository. In Valley, open Settings → **Plugins** → **GitHub**, choose **Add plugin**, paste `https://github.com/nausicaa-io/valley-plugin-weather` into **Repository URL** and choose **Check repository**. Pick a branch under **Branch** (normally `main`) and choose **Install**. The repository includes the compiled plugin, so installation needs neither Git nor npm. Once Weather is listed in the Valley Community marketplace, it can also be installed from Settings → **Plugins** → **Community** with **Search community**.

Requires Valley desktop 0.1.0 or later and plugin API v5; the box in Calendar's right sidebar needs SDK 8.10 and Calendar 3.3.48 or later.

## Use in detail

### Places

Places are chosen with the app's address search: type a city or address and click one of the suggestions (with a small map); text typed without a pick is looked up with Open-Meteo's geocoding. The first place becomes the main place. Settings → **Weather** holds the main place (a dropdown of your saved places, or **None**) and the units; places are added and managed in the sidebar.

### Sidebars

- Left sidebar (its own Icon Rail icon): a full-width list of every place with the sky, the temperature and today's high and low, in your order (drag a row to move it); a click opens the place on the Weather page (⌘ or middle click: a new tab), and the place of the focused Weather tab is selected. The search field under the title adds a place: while you type, the places make room for address suggestions in the sidebar itself; click one, or pick it with ↑/↓ and press Enter or the + beside the field; Escape goes back. The header's corner button opens the Weather page. Right-click a place to open it on the Weather page, set it as the main place, move it, copy a code block for it, or remove it.
- Right sidebar: opens on the main place, so the weather is there from the start; a click on the place name shows the same place list as the left sidebar to switch to another place or add one, and its corner button opens the Weather page. Without a main place it asks for one. To have it open with the app, keep Weather in Settings → Appearance → Plugin startup.

### Page

The Weather page (from either sidebar) shows one place in full; its tab is named after the place and its icon shows the current sky. The first bar names the place. Below: the current conditions beside wind, gusts, humidity, precipitation, pressure, today's chance of rain, the UV index now and today's highest, each with its WHO band (Low, Moderate, High, Very high, Extreme), sunrise and sunset; the next 48 hours as a strip and a chart (temperature, feels-like, chance of precipitation; hovering shows each hour's values with its UV index); the weather map with every place as a pin and an Open-Meteo layer of temperature, precipitation, wind or cloud cover over the shown area, now and for each of the next 24 hours (move the time slider or press Play to watch the forecast) (drag to pan, + and − or a pinch to zoom; a pin selects its place; the pin button under + and − hides or shows your places); and the next 16 days as a chart and a list. The page adapts down to phone widths.

### Footer

A permanent footer chip (beside the clock by default; move or hide it like any footer item) shows the main place's sky and temperature; hover it to see the place, click it to open its Weather page. Without a main place it shows a muted "–°" whose click opens Settings → Weather.

### Bookmarks

A Weather tab can be saved with Save bookmark in its tab menu. The bookmark is named after the place, shows its region, and reopens that place's Weather page.

### Calendar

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

## Build

Node 24.19.0 and npm 11.17.0.

```bash
npm ci
npm run check
```

`npm run check` runs the tests, typecheck and lint and rebuilds `runtime/`. SDK, testkit and build tools are vendored in `vendor/`; `build.mjs` keeps unused SDK interop contracts out of the bundle. The weather glyphs in `src/icons.ts` are drawn for this plugin. The gallery pictures are captured from the steps in `tests/showcase/shots.json` with invented forecasts served on the local machine in Open-Meteo's format, never from Open-Meteo itself; the map's base tiles are left out of them.

## Privacy

Weather sends the coordinates of your places to `api.open-meteo.com` and typed place names to `geocoding-api.open-meteo.com`, and asks `tile.openstreetmap.org` for the map tiles of the area you look at, with a User-Agent naming the plugin and no account, key or cookie. Nothing else leaves the device.

## License

MIT — see [LICENSE](LICENSE).
