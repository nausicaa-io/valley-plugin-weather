/**
 * The Weather page's charts, drawn as SVG at the measured width: the next hours (temperature,
 * feels-like and the chance of precipitation) and the days (low-to-high range and precipitation).
 * Hovering shows the values of the hour or day under the pointer.
 */
import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { hourLabel, precipitation, temperature, uvIndex, weekday, wind, type DayWeather, type HourWeather, type UnitChoice } from './weather'

export const CHART_CSS = `
.weather-chart { position: relative; margin-bottom: 12px; }
.weather-chart-head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 6px; }
.weather-chart-key { display: flex; gap: 12px; color: var(--text-secondary); font-size: var(--smaller-font-size, 0.75rem); }
.weather-chart-key i { display: inline-block; width: 14px; height: 0; margin-right: 5px; vertical-align: middle; border-top: 2px solid var(--accent-color); }
.weather-chart-key i.feels { border-top: 2px dashed var(--text-secondary); }
.weather-chart-key i.rain { height: 8px; border: 0; background: var(--tint-blue-text, #4a8fd9); opacity: 0.55; }
.weather-chart svg { display: block; overflow: visible; font-size: 11px; font-variant-numeric: tabular-nums; }
.weather-chart .grid { stroke: var(--border-light); stroke-width: 1; }
.weather-chart .axis { fill: var(--text-secondary); }
.weather-chart .temp { fill: none; stroke: var(--accent-color); stroke-width: 2; stroke-linejoin: round; }
.weather-chart .area { fill: var(--accent-color); opacity: 0.1; }
.weather-chart .feels { fill: none; stroke: var(--text-secondary); stroke-width: 1.5; stroke-dasharray: 4 3; }
.weather-chart .rain { fill: var(--tint-blue-text, #4a8fd9); opacity: 0.55; }
.weather-chart .range { fill: var(--accent-color); opacity: 0.75; }
.weather-chart .day-label { fill: var(--text-color); }
.weather-chart .cursor { stroke: var(--text-secondary); stroke-width: 1; }
.weather-chart .dot { fill: var(--accent-color); stroke: var(--container-color); stroke-width: 2; }
.weather-chart-tip { position: absolute; top: 34px; transform: translateX(-50%); padding: 4px 8px; border: 1px solid var(--border-light); border-radius: 6px; background: var(--container-color); color: var(--text-color); font-size: var(--smaller-font-size, 0.75rem); white-space: nowrap; pointer-events: none; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2); display: grid; gap: 1px; }
.weather-chart-tip b { color: var(--title-color); }
/* The 16-day chart keeps its tooltip in a line of its own above the plot (25 Nov), so it never covers the neighbouring days. */
.weather-chart-tipline { position: relative; height: 24px; margin-bottom: 4px; }
.weather-chart-tipline .weather-chart-tip { top: 0; transform: none; display: flex; align-items: center; gap: 10px; padding: 3px 8px; }
`

/** Round steps for an axis: 1, 2, 5 or 10 times a power of ten, about four lines. */
export function niceStep(span: number): number {
  const raw = Math.max(span, 1) / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map(factor => factor * power).find(step => step >= raw) ?? 10 * power
}

export function createCharts(api: ValleyPluginApi, t: (key: string) => string) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>

  function useWidth(ref: { current: HTMLElement | null }): number {
    const [width, setWidth] = React.useState(0)
    React.useLayoutEffect(() => {
      const element = ref.current
      if (!element) return
      const measure = () => setWidth(Math.max(240, element.clientWidth - 24))
      measure()
      const Resize = (element.ownerDocument.defaultView as typeof window | null)?.ResizeObserver
      const observer = Resize ? new Resize(measure) : null
      observer?.observe(element)
      return () => observer?.disconnect()
    }, [])
    return width
  }

  /** Temperature unit conversion for plotting: the chart scale follows the shown unit. */
  const value = (celsius: number, unit: string) => unit === 'f' ? celsius * 9 / 5 + 32 : unit === 'k' ? celsius + 273.15 : celsius

  const HOUR = { left: 34, right: 8, top: 8, plot: 150, gap: 18, band: 46, bottom: 20 }
  /** The hour chart's scales and everything that does not follow the pointer, worked out once per forecast and width. */
  function hourPlot(rows: HourWeather[], width: number, unit: string, format: '24h' | '12h', language: string) {
    const { left, right, top, plot, gap, band } = HOUR
    const height = top + plot + gap + band + HOUR.bottom
    const temps = rows.flatMap(row => [value(row.temperature, unit), value(Number.isNaN(row.apparent) ? row.temperature : row.apparent, unit)])
    const step = niceStep(Math.max(...temps) - Math.min(...temps))
    const low = Math.floor(Math.min(...temps) / step) * step, high = Math.ceil(Math.max(...temps) / step) * step || low + step
    const x = (index: number) => left + index * (width - left - right) / (rows.length - 1)
    const y = (v: number) => top + plot - (v - low) / (high - low || 1) * plot
    const line = (pick: (row: HourWeather) => number) => rows.map((row, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value(pick(row), unit)).toFixed(1)}`).join('')
    const temp = line(row => row.temperature)
    const feels = line(row => Number.isNaN(row.apparent) ? row.temperature : row.apparent)
    const area = `${temp}L${x(rows.length - 1).toFixed(1)},${top + plot}L${x(0).toFixed(1)},${top + plot}Z`
    const bandTop = top + plot + gap
    const barWidth = Math.max(2, (width - left - right) / rows.length - 2)
    const grid: Node[] = []
    for (let v = low; v <= high + 1e-9; v += step) {
      grid.push(h('line', { key: `g${v}`, className: 'grid', x1: left, x2: width - right, y1: y(v), y2: y(v) }))
      grid.push(h('text', { key: `t${v}`, className: 'axis', x: left - 6, y: y(v) + 4, textAnchor: 'end' }, `${Math.round(v)}°`))
    }
    // Hour labels every six hours, every twelve when the plot is too narrow for them (phones).
    const hourStep = (width - left - right) / rows.length * 6 < 36 ? 12 : 6
    const ticks: Node[] = []
    rows.forEach((row, index) => {
      const hour = Number(/T(\d{2})/.exec(row.time)?.[1] ?? -1)
      if (hour === 0 && index > 0) {
        ticks.push(h('line', { key: `d${index}`, className: 'grid', x1: x(index), x2: x(index), y1: top, y2: bandTop + band }))
        ticks.push(h('text', { key: `w${index}`, className: 'day-label', x: x(index) + 4, y: top + 10 }, weekday(row.time.slice(0, 10), language)))
      }
      if (hour % hourStep === 0) ticks.push(h('text', { key: `h${index}`, className: 'axis', x: x(index), y: height - 4, textAnchor: 'middle' }, hourLabel(row.time, format)))
    })
    const bars = rows.map((row, index) => row.precipitationProbability
      ? h('rect', { key: `r${index}`, className: 'rain', x: x(index) - barWidth / 2, width: barWidth, y: bandTop + band * (1 - row.precipitationProbability / 100), height: band * row.precipitationProbability / 100, rx: 1 })
      : null)
    const fixed = [
      ...grid,
      h('line', { key: 'base', className: 'grid', x1: left, x2: width - right, y1: bandTop + band, y2: bandTop + band }),
      h('text', { key: 'full', className: 'axis', x: left - 6, y: bandTop + 10, textAnchor: 'end' }, '100%'),
      ...bars,
      h('path', { key: 'area', className: 'area', d: area }),
      h('path', { key: 'feels', className: 'feels', d: feels }),
      h('path', { key: 'temp', className: 'temp', d: temp }),
      ...ticks
    ]
    return { x, y, height, bandTop, fixed }
  }

  function HourChart({ rows, units, format, language }: { rows: HourWeather[]; units: UnitChoice; format: '24h' | '12h'; language: string }): Node {
    const ref = React.useRef<HTMLDivElement>(null)
    const width = useWidth(ref)
    const [hover, setHover] = React.useState<number | null>(null)
    const drawn = React.useMemo(() => width && rows.length >= 2 ? hourPlot(rows, width, units.temperature, format, language) : null, [rows, width, units.temperature, format, language])
    if (!width) return h('div', { ref, className: 'weather-chart', style: { minHeight: 240 } })
    if (!drawn) return h('div', { ref, className: 'weather-chart' }, t('empty'))
    const { left, right, top, band } = HOUR
    const { x, y, height, bandTop, fixed } = drawn
    const at = hover === null ? null : rows[hover]
    return h('div', { ref, className: 'weather-chart' },
      h('div', { className: 'weather-chart-head' },
        h('span', { className: 'weather-chart-key' },
          h('span', null, h('i'), t('page.temperature')), h('span', null, h('i', { className: 'feels' }), t('feelsLike')), h('span', null, h('i', { className: 'rain' }), t('page.rainChance')))),
      h('svg', {
        width, height, role: 'img', 'aria-label': t('page.nextHours'),
        onPointerMove: (event: PointerEvent) => {
          const box = (event.currentTarget as SVGElement).getBoundingClientRect()
          const index = Math.round((event.clientX - box.left - left) / ((width - left - right) / (rows.length - 1)))
          setHover(Math.max(0, Math.min(rows.length - 1, index)))
        },
        onPointerLeave: () => setHover(null)
      },
      ...fixed,
      at && hover !== null ? h('line', { className: 'cursor', x1: x(hover), x2: x(hover), y1: top, y2: bandTop + band }) : null,
      at && hover !== null ? h('circle', { className: 'dot', cx: x(hover), cy: y(value(at.temperature, units.temperature)), r: 4 }) : null),
      at && hover !== null ? h('div', { className: 'weather-chart-tip', style: { left: Math.min(Math.max(x(hover) + 12, 70), width - 40) } },
        h('b', null, `${weekday(at.time.slice(0, 10), language)} ${hourLabel(at.time, format)}${format === '24h' ? ':00' : ''}`),
        h('span', null, `${t('page.temperature')} ${temperature(at.temperature, units.temperature)} · ${t('feelsLike')} ${temperature(at.apparent, units.temperature)}`),
        h('span', null, `${t('page.rainChance')} ${at.precipitationProbability ?? 0} %${at.precipitation ? ` · ${precipitation(at.precipitation, units.precipitation)}` : ''}`),
        at.wind !== null || at.uv != null ? h('span', null, [at.wind !== null ? `${t('wind')} ${wind(at.wind, units.wind)}` : '', at.uv != null ? `${t('page.uv')} ${uvIndex(at.uv, t)}` : ''].filter(Boolean).join(' · ')) : null) : null)
  }

  const DAY = { left: 34, right: 8, top: 18, plot: 140, gap: 22, band: 34, bottom: 20 }
  /** The day chart's scales and its bars and labels, worked out once per forecast and width. */
  function dayPlot(rows: DayWeather[], width: number, unit: string, language: string) {
    const { left, right, top, plot, gap, band } = DAY
    const height = top + plot + gap + band + DAY.bottom
    const lows = rows.map(row => value(row.min, unit)), highs = rows.map(row => value(row.max, unit))
    const step = niceStep(Math.max(...highs) - Math.min(...lows))
    const low = Math.floor(Math.min(...lows) / step) * step, high = Math.ceil(Math.max(...highs) / step) * step || low + step
    const column = (width - left - right) / rows.length
    const cx = (index: number) => left + column * (index + 0.5)
    const y = (v: number) => top + plot - (v - low) / (high - low || 1) * plot
    const wettest = Math.max(...rows.map(row => row.precipitation || 0), 1)
    const bandTop = top + plot + gap
    const barWidth = Math.min(18, Math.max(4, column * 0.45))
    // Day names need about 30px; on narrow plots every second (or third) day is named.
    const dayStep = column >= 30 ? 1 : column >= 15 ? 2 : 3
    const grid: Node[] = []
    for (let v = low; v <= high + 1e-9; v += step) {
      grid.push(h('line', { key: `g${v}`, className: 'grid', x1: left, x2: width - right, y1: y(v), y2: y(v) }))
      grid.push(h('text', { key: `t${v}`, className: 'axis', x: left - 6, y: y(v) + 4, textAnchor: 'end' }, `${Math.round(v)}°`))
    }
    const fixed = [
      ...grid,
      ...rows.flatMap((row, index) => {
        const yHigh = y(highs[index]), yLow = y(lows[index])
        const rain = (row.precipitation || 0) / wettest * band
        return [
          h('rect', { key: `b${index}`, className: 'range', x: cx(index) - barWidth / 2, width: barWidth, y: yHigh, height: Math.max(2, yLow - yHigh), rx: Math.min(2, Math.max(2, yLow - yHigh) / 2) }),
          column >= 26 ? h('text', { key: `x${index}`, className: 'axis', x: cx(index), y: yHigh - 4, textAnchor: 'middle' }, `${Math.round(highs[index])}°`) : null,
          column >= 26 ? h('text', { key: `n${index}`, className: 'axis', x: cx(index), y: yLow + 12, textAnchor: 'middle' }, `${Math.round(lows[index])}°`) : null,
          rain > 0 ? h('rect', { key: `p${index}`, className: 'rain', x: cx(index) - barWidth / 2, width: barWidth, y: bandTop + band - rain, height: rain, rx: 1 }) : null,
          index % dayStep === 0 ? h('text', { key: `d${index}`, className: 'day-label', x: cx(index), y: height - 4, textAnchor: 'middle' }, index === 0 ? t('today') : weekday(row.date, language)) : null
        ]
      }),
      h('line', { key: 'base', className: 'grid', x1: left, x2: width - right, y1: bandTop + band, y2: bandTop + band })
    ]
    return { column, cx, height, fixed }
  }

  function DayChart({ rows, units, language }: { rows: DayWeather[]; units: UnitChoice; language: string }): Node {
    const ref = React.useRef<HTMLDivElement>(null)
    const width = useWidth(ref)
    const [hover, setHover] = React.useState<number | null>(null)
    const tipRef = React.useRef<HTMLDivElement>(null)
    const [tipWidth, setTipWidth] = React.useState(0)
    React.useLayoutEffect(() => { setTipWidth(tipRef.current?.offsetWidth ?? 0) }, [hover, width])
    const drawn = React.useMemo(() => width && rows.length ? dayPlot(rows, width, units.temperature, language) : null, [rows, width, units.temperature, language])
    if (!width) return h('div', { ref, className: 'weather-chart', style: { minHeight: 240 } })
    if (!drawn) return h('div', { ref, className: 'weather-chart' }, t('empty'))
    const { left, top, plot, gap, band } = DAY
    const { column, cx, height, fixed } = drawn
    const at = hover === null ? null : rows[hover]
    return h('div', { ref, className: 'weather-chart' },
      h('div', { className: 'weather-chart-head' },
        h('span', { className: 'weather-chart-key' }, h('span', null, h('i'), t('page.range')), h('span', null, h('i', { className: 'rain' }), t('precipitation')))),
      h('div', { className: 'weather-chart-tipline' },
        at && hover !== null ? h('div', { ref: tipRef, className: 'weather-chart-tip', role: 'status', style: { left: Math.max(0, Math.min(cx(hover) - tipWidth / 2, width - tipWidth)) } },
          h('b', null, hover === 0 ? t('today') : weekday(at.date, language)),
          h('span', null, `${t('high')} ${temperature(at.max, units.temperature)} · ${t('low')} ${temperature(at.min, units.temperature)}`),
          h('span', null, `${t('precipitation')} ${precipitation(at.precipitation || 0, units.precipitation)}${at.precipitationProbability ? ` · ${at.precipitationProbability} %` : ''}`),
          h('span', null, `${t('wind')} ${wind(at.windMax, units.wind)}${at.uvMax !== null ? ` · ${t('page.uv')} ${uvIndex(at.uvMax, t)}` : ''}`)) : null),
      h('svg', {
        width, height, role: 'img', 'aria-label': t('page.nextDays'),
        onPointerMove: (event: PointerEvent) => {
          const box = (event.currentTarget as SVGElement).getBoundingClientRect()
          setHover(Math.max(0, Math.min(rows.length - 1, Math.floor((event.clientX - box.left - left) / column))))
        },
        onPointerLeave: () => setHover(null)
      },
      at && hover !== null ? h('rect', { x: left + column * hover, width: column, y: top - 14, height: plot + gap + band + 14, fill: 'var(--hover-bg)', rx: 4 }) : null,
      ...fixed))
  }

  return { HourChart, DayChart }
}
