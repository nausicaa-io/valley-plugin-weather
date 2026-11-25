# Weather for Valley

Current weather, an hourly strip and daily forecasts in your notes, from the free [Open-Meteo](https://open-meteo.com/) API. No account, token or API key is needed.

## Sidebar

Weather has its own icon in the Icon Rail. Its left-sidebar panel lists your places, each with the sky, the temperature and today's high and low; a click opens that place's forecast in the panel. Type a place in the search field and press Enter to add it (it is added only when Open-Meteo finds it). Right-click a place to move it up or down, copy a code block for it, or remove it. The places are kept in their order in the plugin settings; while the list is empty, the Default location is shown.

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
| `view` | `forecast` (default: now, the next hours and the days), `current`, `hourly` or `daily`. |
| `days` | 1–16 days, default 7. |
| `hours` | 1–48 hours from the current one, default 24. |
| `name` | A title shown instead of the place name. |
| `units` | `metric` or `imperial`; otherwise the app's Settings → Preferences → Units (temperature, wind, precipitation, pressure). |

A block without a location uses the Default location from Settings → Weather. The block refreshes every 15 minutes while its note is shown. Times are the local time of the place, in the app's time format; the header names the place's time zone when it differs from the computer's.

## Data

- Forecast: `api.open-meteo.com/v1/forecast` with `timezone=auto`, always in metric units; the plugin converts to the chosen units.
- Places: `geocoding-api.open-meteo.com/v1/search`.

The package may reach only these two hosts. Forecasts are kept in memory for 10 minutes, places in the plugin cache for 30 days (a place that was not found for one day). Weather codes are the WMO interpretation codes Open-Meteo documents. Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); every block credits it. The free API is for non-commercial use within its fair-use limits; when it answers with a rate limit, the block says so.

## Development

Node 24.19.0 and npm 11.17.0. Run `npm ci`, then `npm run check` (tests, typecheck, lint, build). SDK, testkit and build tools are vendored in `vendor/`. The weather glyphs in `src/icons.ts` are drawn for this plugin.

## License

MIT
