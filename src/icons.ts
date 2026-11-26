import type { Glyph } from './weather'

/**
 * Weather glyphs drawn for this plugin on a 24px grid (stroke `currentColor`), so they follow
 * the theme. A cloud in front of the sun or moon carries `mask`, filled with the card background.
 */
export interface Shape { tag: 'path' | 'circle'; d?: string; cx?: number; cy?: number; r?: number; mask?: boolean; dot?: boolean; transform?: string }

const CLOUD = 'M6.5 19h11a4.5 4.5 0 0 0 .4-8.98A6 6 0 0 0 6.2 11.5 3.75 3.75 0 0 0 6.5 19z'
const SUN: Shape[] = [
  { tag: 'circle', cx: 12, cy: 12, r: 4 },
  { tag: 'path', d: 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41' }
]
const MOON: Shape[] = [{ tag: 'path', d: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' }]
const SMALL_SUN: Shape[] = [
  { tag: 'circle', cx: 8, cy: 8, r: 3 },
  { tag: 'path', d: 'M8 2.5v1.2M2.5 8h1.2M4.1 4.1l.85.85M11.9 4.1l-.85.85M4.1 11.9l.85-.85' }
]
const SMALL_MOON: Shape[] = [{ tag: 'path', d: 'M12 9.8A5 5 0 1 1 6.2 3.5a4 4 0 0 0 5.8 6.3z' }]
const FRONT_CLOUD: Shape = { tag: 'path', d: CLOUD, mask: true, transform: 'translate(2.5 1) scale(0.85)' }
const HIGH_CLOUD: Shape = { tag: 'path', d: CLOUD, transform: 'translate(0 -4)' }
const HIGH_FRONT_CLOUD: Shape = { tag: 'path', d: CLOUD, mask: true, transform: 'translate(2.5 -2.5) scale(0.85)' }
const RAIN: Shape = { tag: 'path', d: 'M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3' }
const DRIZZLE: Shape = { tag: 'path', d: 'M8.5 18.5l-.4 1M12.5 18.5l-.4 1M16.5 18.5l-.4 1M10.5 21l-.4 1M14.5 21l-.4 1' }
const snow = (points: [number, number][]): Shape[] => points.map(([cx, cy]) => ({ tag: 'circle', cx, cy, r: 0.9, dot: true }))

export function glyphShapes(glyph: Glyph, isDay: boolean): Shape[] {
  switch (glyph) {
    case 'clear': return isDay ? SUN : MOON
    case 'partly': return [...(isDay ? SMALL_SUN : SMALL_MOON), FRONT_CLOUD]
    case 'cloudy': return [{ tag: 'path', d: CLOUD }]
    case 'fog': return [HIGH_CLOUD, { tag: 'path', d: 'M5 18.5h14M7 21.5h10' }]
    case 'drizzle': return [HIGH_CLOUD, DRIZZLE]
    case 'rain': return [HIGH_CLOUD, RAIN]
    case 'freezing': return [HIGH_CLOUD, { tag: 'path', d: 'M8.5 18l-1 3M16.5 18l-1 3' }, ...snow([[12, 19.5]])]
    case 'snow': return [HIGH_CLOUD, ...snow([[8, 18.5], [12, 18.5], [16, 18.5], [10, 21.5], [14, 21.5]])]
    case 'showers': return [...(isDay ? SMALL_SUN : SMALL_MOON), HIGH_FRONT_CLOUD, { tag: 'path', d: 'M10.5 18.5l-1 3M14.5 18.5l-1 3' }]
    case 'snowShowers': return [...(isDay ? SMALL_SUN : SMALL_MOON), HIGH_FRONT_CLOUD, ...snow([[10, 19.5], [14, 19.5], [12, 22]])]
    case 'thunder': return [HIGH_CLOUD, { tag: 'path', d: 'M13 14.5l-3 4h4l-3 4.5' }]
  }
}

/** Arrow pointing where the wind blows to (it is named after where it comes from). */
export const WIND_ARROW: Shape[] = [{ tag: 'path', d: 'M12 4v16M7 15l5 5 5-5' }]
export const DROP: Shape[] = [{ tag: 'path', d: 'M12 3.5s-5.5 6.2-5.5 10a5.5 5.5 0 0 0 11 0c0-3.8-5.5-10-5.5-10z' }]
export const SUNRISE: Shape[] = [{ tag: 'path', d: 'M17 18a5 5 0 0 0-10 0M12 2v7M8.5 5.5L12 2l3.5 3.5M3 22h18M4.22 10.22l1.42 1.42M1 18h2M21 18h2M18.36 11.64l1.42-1.42' }]
export const SUNSET: Shape[] = [{ tag: 'path', d: 'M17 18a5 5 0 0 0-10 0M12 9V2M8.5 5.5L12 9l3.5-3.5M3 22h18M4.22 10.22l1.42 1.42M1 18h2M21 18h2M18.36 11.64l1.42-1.42' }]
export const HOME: Shape[] = [{ tag: 'path', d: 'M4 11l8-7 8 7M6 9.5V20h4.5v-5.5h3V20H18V9.5' }]
/** A page with an arrow out of it: open the Weather page. */
export const OPEN: Shape[] = [{ tag: 'path', d: 'M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }]
export const PLUS: Shape[] = [{ tag: 'path', d: 'M12 5v14M5 12h14' }]
export const MINUS: Shape[] = [{ tag: 'path', d: 'M5 12h14' }]
export const TARGET: Shape[] = [{ tag: 'circle', cx: 12, cy: 12, r: 7 }, { tag: 'circle', cx: 12, cy: 12, r: 2.5 }, { tag: 'path', d: 'M12 2v3M12 19v3M2 12h3M19 12h3' }]
export const PIN: Shape[] = [{ tag: 'path', d: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z' }, { tag: 'circle', cx: 12, cy: 10, r: 2.3 }]
export const SEARCH: Shape[] = [{ tag: 'circle', cx: 11, cy: 11, r: 6.5 }, { tag: 'path', d: 'M16 16l4.5 4.5' }]
export const CLOSE: Shape[] = [{ tag: 'path', d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }]
export const PLAY: Shape[] = [{ tag: 'path', d: 'M8 5.5v13l10.5-6.5z' }]
export const PAUSE: Shape[] = [{ tag: 'path', d: 'M9 5.5v13M15 5.5v13' }]

/**
 * A glyph as a `data:` SVG for a workspace tab icon. The host paints every shape in the icon colour
 * and has no background fill, so a masked cloud is drawn as an outline there.
 */
export function glyphIconSrc(glyph: Glyph, isDay: boolean): string {
  const shapes = glyphShapes(glyph, isDay).map(shape => {
    const attrs = shape.tag === 'path' ? `d="${shape.d}"` : `cx="${shape.cx}" cy="${shape.cy}" r="${shape.r}"`
    return `<${shape.tag} ${attrs}${shape.transform ? ` transform="${shape.transform}"` : ''}${shape.dot ? ' fill="currentColor"' : ''}/>`
  }).join('')
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`)}`
}
