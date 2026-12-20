# Weather

## Weather for the places you care about

Current weather, forecasts for 48 hours and 16 days, and a weather map for the places you save, in Valley's sidebars, on a page and in your notes. The data comes from Open-Meteo, without an account or API key.

![Weather page for Zürich with the current sky, temperature and details, the next 48 hours as icons and a temperature chart, and the saved places with their current weather in the left sidebar](gallery/dark/page.png)

## Your places at a glance

The Weather sidebar lists every place you save with its sky, temperature and today's high and low. A click opens the place on the Weather page: the current conditions with wind, gusts, humidity, pressure, the UV index, sunrise and sunset, and the next 48 hours as a strip of hours and a chart of temperature, feels-like and chance of precipitation. Add a place with **Add a place** at the top of the sidebar, drag places into your order, and right-click one to set it as the main place.

## A map of the next 24 hours

![Weather map around Zürich with the temperature layer, colder over the Alps and warmer to the north, pins for Basel, Zürich and Lucerne, a colour legend and a time bar to play the next 24 hours](gallery/dark/map.png)

The **Weather map** shows your places as pins over a layer of **Temperature**, **Precipitation**, **Wind** or **Clouds** for the shown area. Move the time bar or press **Play the next 24 hours** to watch the forecast change hour by hour; drag to pan and zoom with + and −.

## Sixteen days ahead

![Next 16 days for Zürich as a chart of highs and lows and a list with the sky, chance of precipitation and temperature range for each day, with snow early in the week](gallery/dark/days.png)

**Next 16 days** charts each day's high and low with its precipitation, and lists every day with its sky, chance of precipitation and temperature range.

## Weather in your notes

![A note about a trip to Lisbon with a compact weather chip and a forecast block for Lisbon, and the Weather view for Zürich in the right sidebar](gallery/dark/note.png)

A `weather` code block puts the forecast of any place into a note: a one-line chip in the text, the full forecast, the hours, the days, or a small block for rain, sun, wind or the UV index. The right sidebar keeps the main place's weather beside whatever you are working on, and the footer shows its sky and temperature.

![Rain chances for the next 24 hours and the coming week for Lisbon in a note, and Calendar's month view in the right sidebar with a weather box showing snowfall in Zürich on the selected day](gallery/dark/calendar.png)

In Calendar's month view, the right sidebar shows the main place's weather for the selected day above that day's events and tasks.

## Your data and the network

- **Your places.** Saved places and the main place are kept in the realm's `.valley/plugins/data/weather/config.json`; the units in the realm's shared `.valley/data/units.json`.
- **Network.** Weather connects to three hosts only: `api.open-meteo.com` for forecasts and the map layer, `geocoding-api.open-meteo.com` for place names typed into a code block or the sidebar, and `tile.openstreetmap.org` for the map's base tiles. No account, key or cookie is sent. Place suggestions while you type come from Valley's own address search.
- **Caching.** A forecast is kept in memory for 10 minutes per place, the map layer for 15 minutes per area and map tiles up to a few megabytes; found places are cached for 30 days. Nothing else is stored.
- **Credit.** Weather data by Open-Meteo.com, licensed under CC BY 4.0; every view credits it.

[repository]: https://github.com/nausicaa-io/valley-plugin-weather
