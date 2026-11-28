export const SAMPLE = {
  latitude: 47.376667, longitude: 8.543693, timezone: 'Europe/Zurich', elevation: 408,
  current: { time: '2026-11-25T09:15', temperature_2m: 1.6, apparent_temperature: -1.5, relative_humidity_2m: 92, is_day: 1, precipitation: 0.2, weather_code: 61, pressure_msl: 1014.4, wind_speed_10m: 6.7, wind_direction_10m: 16, wind_gusts_10m: 16.2, uv_index: 0.35 },
  hourly: {
    time: ['2026-11-25T08:00', '2026-11-25T09:00', '2026-11-25T10:00', '2026-11-25T11:00'],
    temperature_2m: [1.2, 1.6, 1.6, 2.1], precipitation_probability: [20, 38, 63, null], weather_code: [3, 61, 3, 3], is_day: [1, 1, 1, 1], uv_index: [0.1, 0.3, 0.7, null]
  },
  daily: {
    time: ['2026-11-25', '2026-11-26'], weather_code: [61, 0], temperature_2m_max: [4.1, 6], temperature_2m_min: [-0.4, -2.2],
    precipitation_sum: [2.3, 0], precipitation_probability_max: [80, 5], sunrise: ['2026-11-25T07:40', '2026-11-26T07:41'], sunset: ['2026-11-25T16:42', '2026-11-26T16:41'],
    wind_speed_10m_max: [12.4, 9], uv_index_max: [0.9, 1.4]
  }
}
