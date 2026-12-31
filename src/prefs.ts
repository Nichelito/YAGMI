import { useSyncExternalStore } from 'react'
import { setCalendar, type TaskSort } from './logic'

// How the app looks and behaves on this device. Kept outside the database so that it is known before the first paint.
export type Grouping = 'manual' | 'area' | 'moment'
export type BarMode = 'all' | 'habits' | 'split'
export type CalendarView = 'day' | 'week' | 'month' | 'quarter'
export const PAGES = ['today', 'dashboard', 'projects', 'tasks', 'calendar', 'vision', 'goals', 'habits', 'settings'] as const
export type Page = (typeof PAGES)[number]
export type MenuItem = Page | 'activity' | 'structure'
export interface Menu { top: MenuItem[]; activity: Page[]; structure: Page[]; names: Partial<Record<MenuItem, string>>; hidden: MenuItem[] }
export const MENU: Menu = { top: ['today', 'dashboard', 'activity', 'structure'], activity: ['projects', 'tasks', 'calendar'], structure: ['vision', 'goals', 'habits'], names: {}, hidden: [] }
export interface Filter { area: string | null; link: string | null; done: boolean }
export const FILTER: Filter = { area: null, link: null, done: false }
export const COLUMNS = ['due', 'priority', 'area', 'link', 'project'] as const
export type Column = (typeof COLUMNS)[number]

export interface Prefs {
  theme: 'dark' | 'light'
  weekStart: 0 | 1
  hours: 24 | 12
  /** Hours shown in the calendar, in minutes after midnight. */
  from: number
  to: number
  bar: BarMode
  sound: boolean
  motion: boolean
  group: Grouping
  sort: TaskSort
  view: CalendarView
  split: 'side' | 'below'
  palette: string[]
  menu: Menu
  welcomed: boolean
  filters: Record<string, Filter>
  taskList: { sort: 'due' | 'priority' | 'newest' | 'name'; show: Column[] }
}
const DEFAULTS: Prefs = {
  theme: 'dark', weekStart: 1, hours: 24, from: 0, to: 1440, bar: 'all', sound: true, motion: true, group: 'moment', sort: 'due', view: 'week', split: 'side',
  palette: [], menu: MENU, welcomed: false, filters: {}, taskList: { sort: 'due', show: ['due', 'priority', 'area', 'project'] },
}

const KEY = 'yagmi-prefs'
/** Keeps only what has the right shape, so that an old or edited copy can't break the app. */
function clean(raw: unknown): Prefs {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>, out = { ...DEFAULTS } as Record<string, unknown>
  for (const [k, d] of Object.entries(DEFAULTS)) if (r[k] !== undefined && typeof r[k] === typeof d && Array.isArray(r[k]) === Array.isArray(d) && r[k] !== null) out[k] = r[k]
  const p = out as unknown as Prefs, same = (a: string[] | undefined, b: string[]) => Array.isArray(a) && [...a].sort().join() === [...b].sort().join()
  const m = p.menu
  if (!same(m.top, MENU.top) || !same(m.activity, MENU.activity) || !same(m.structure, MENU.structure) || !m.names || !Array.isArray(m.hidden)) p.menu = MENU
  p.palette = p.palette.filter(c => /^#[0-9a-f]{6}$/i.test(c))
  if (p.theme !== 'light') p.theme = 'dark'
  if (p.weekStart !== 0) p.weekStart = 1
  if (p.hours !== 12) p.hours = 24
  if (!(p.from >= 0 && p.to <= 1440 && p.to - p.from >= 60)) { p.from = 0; p.to = 1440 }
  if (!Array.isArray(p.taskList.show)) p.taskList = DEFAULTS.taskList
  return p
}
function read(): Prefs {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return clean(JSON.parse(saved))
    // Choices made in earlier versions, which had a key each.
    const old = (k: string) => localStorage.getItem(`yagmi-${k}`)
    return clean({ ...(old('sound') && { sound: old('sound') !== 'off' }), ...(old('motion') && { motion: old('motion') !== 'off' }), ...(old('bar') && { bar: old('bar') }), ...(old('plan') && { view: old('plan') }) })
  } catch { return DEFAULTS }
}

let prefs = read()
const listeners = new Set<() => void>()
function apply() {
  document.documentElement.dataset.theme = prefs.theme
  document.documentElement.dataset.motion = prefs.motion ? 'on' : 'off'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', prefs.theme === 'dark' ? '#15173a' : '#e6ecf8')
  setCalendar(prefs.weekStart, prefs.hours === 24)
}
apply()
export const getPrefs = () => prefs
export function setPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change }
  try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* private mode */ }
  apply()
  listeners.forEach(l => l())
}
/** From a backup, on a device where nothing was chosen yet. */
export function adoptPrefs(raw: unknown) {
  let own = null
  try { own = localStorage.getItem(KEY) } catch { /* private mode */ }
  if (raw && !own) setPrefs(clean(raw))
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const usePrefs = () => useSyncExternalStore(subscribe, getPrefs)
