import { vi } from 'vitest'
import { act, render } from '@testing-library/react'
import type { ComponentType } from 'react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import type { AddressValue } from '@valley/plugin-sdk'
import { parseForecast } from '../src/backend/index'
import { GRID_POINTS, GRID_SERIES, type GridData, type GridSeries, type Place } from '../src/weather'
import en from '../locales/en.json'
import { SAMPLE } from './sample'

export const t = (key: string) => (en as Record<string, string>)[key] ?? key
export const forecast = parseForecast(SAMPLE, 24)
export const place = (name: string, latitude = 47.37, longitude = 8.55): Place => ({ name, region: '', country: 'Switzerland', latitude, longitude })

/** A mock API with live settings, captured views, a scripted menu and address picker, and a scripted backend. */
export function harness(settings: Record<string, unknown> = {}, answers: (name: string, input: Record<string, unknown>) => unknown = name => name === 'weather.grid' ? { times: [], values: new Uint8Array(0) } : forecast) {
  const mock = createMockValleyApi()
  const api = mock.api
  const calls: [string, Record<string, unknown>][] = []
  const listeners = new Set<() => void>()
  const views = new Map<string, ComponentType<Record<string, unknown>>>()
  api.backend.call = vi.fn(async (name: string, input: Record<string, unknown>) => { calls.push([name, input]); return answers(name, input) }) as unknown as typeof api.backend.call
  api.settings.get = () => settings
  api.settings.set = vi.fn(async (key: string, value: unknown) => { settings[key] = value; for (const listener of [...listeners]) listener(); return { ok: true } }) as unknown as typeof api.settings.set
  api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  api.settings.core.get = () => undefined
  const menu = vi.fn(async (..._args: unknown[]) => null as string | null)
  api.ui.openMenu = menu as unknown as typeof api.ui.openMenu
  const pick = vi.fn(async (..._args: unknown[]) => null as AddressValue | null)
  api.ui.pickAddress = pick as unknown as typeof api.ui.pickAddress
  api.ui.writeClipboardText = vi.fn(async () => {}) as unknown as typeof api.ui.writeClipboardText
  const openMainTab = vi.fn()
  api.workspace.openMainTab = openMainTab as unknown as typeof api.workspace.openMainTab
  api.workspace.setMainTabTitle = vi.fn() as unknown as typeof api.workspace.setMainTabTitle
  api.registerView = vi.fn((key: string, view: ComponentType<Record<string, unknown>>) => { views.set(key, view) }) as unknown as typeof api.registerView
  const show = (key: string, props: Record<string, unknown> = {}) => render(api.React.createElement(views.get(key)!, props))
  return { api, calls, settings, menu, pick, openMainTab, show, emitState: mock.emitState }
}

/** Lets every pending backend answer land inside act, so no state update trails a test. */
export const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0)) })

/** A weather layer answer as the backend packs it: `value(series, frame, point)` for every series, frame and grid point. */
export function packGrid(times: number[], value: (series: GridSeries, frame: number, point: number) => number | null): GridData {
  const values = new Float64Array(GRID_SERIES.length * times.length * GRID_POINTS)
  GRID_SERIES.forEach((series, index) => {
    for (let frame = 0; frame < times.length; frame++) for (let point = 0; point < GRID_POINTS; point++) values[(index * times.length + frame) * GRID_POINTS + point] = value(series, frame, point) ?? Number.NaN
  })
  return { times, values: new Uint8Array(values.buffer) }
}
const GRID_BASE: Record<GridSeries, number> = { temperature: 3, precipitation: 0.5, wind: 10, windDirection: 90, cloud: 40 }
/** A weather layer answer of `frames` hours for every grid point. */
export function gridAnswer(frames: number): GridData {
  const now = Date.now()
  return packGrid(Array.from({ length: frames }, (_, index) => now + index * 3_600_000), (series, frame) => GRID_BASE[series] + frame)
}
