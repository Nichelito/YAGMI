import { useSyncExternalStore } from 'react'
import { desk } from './desktop'
import { END_SOUND, EVENING, NOTE_KINDS, PENDING_VIEW, PLAIN, readQuery, READY, setCalendar, type ListKind, type NoteKind, type Query, type SavedView, type TaskSort } from './logic'

// How the app looks and behaves on this device. Kept outside the database so that it is known before the first paint.
export type BarMode = 'all' | 'habits' | 'split'
export type CalendarView = 'day' | 'week' | 'month' | 'quarter'
export const PAGES = ['today', 'dashboard', 'projects', 'tasks', 'calendar', 'vision', 'goals', 'habits', 'notes', 'journal', 'timers', 'settings'] as const
export type Page = (typeof PAGES)[number]
export interface MenuGroup { id: string; name: string; pages: Page[] }
/** Pages and groups of pages, in order. Settings has its own button, so it isn't part of this. */
export interface Menu { items: (Page | MenuGroup)[]; names: Partial<Record<Page, string>>; hidden: Page[] }
export const MENU: Menu = {
  items: ['today', 'dashboard', { id: 'activity', name: 'Activity', pages: ['projects', 'tasks', 'calendar'] }, { id: 'structure', name: 'Structure', pages: ['vision', 'goals', 'habits'] }, { id: 'tools', name: 'Tools', pages: ['notes', 'journal', 'timers'] }],
  names: {}, hidden: [],
}
export const COLUMNS = ['due', 'priority', 'area', 'vision', 'goal', 'project'] as const
export type Column = (typeof COLUMNS)[number]
/** `query` is what a list shows now, `view` the saved view it started from, and `all` how the plain list is sorted and grouped. */
export interface ListPrefs { view: string | null; query: Query; all: Query; views: SavedView[] }

export const TIMER_TABS = ['stopwatch', 'timer', 'routine', 'logs'] as const
export type TimerTab = (typeof TIMER_TABS)[number]
export type Sound = 'none' | 'minimal' | 'full'
export interface Prefs {
  theme: 'dark' | 'light'
  weekStart: 0 | 1
  hours: 24 | 12
  /** Hours shown in the calendar, in minutes after midnight. */
  from: number
  to: number
  bar: BarMode
  /** Nothing, only for what is done, or for everything. */
  sound: Sound
  motion: boolean
  sort: TaskSort
  view: CalendarView
  split: 'side' | 'below'
  palette: string[]
  menu: Menu
  welcomed: boolean
  lists: Record<ListKind, ListPrefs>
  columns: Column[]
  /** Which notes the Notes page shows. */
  notes: NoteKind[]
  /** The order of the journal's types, as it was arranged. */
  types: string[]
  /** What the evening asks for on the Today page. */
  evening: string[]
  /** Is the list next to an open note? */
  noteList: boolean
  /** Which part of Timers was open last. */
  timerTab: TimerTab
  /** What a timer ends with, and a routine unless it has its own. */
  endSound: string
  /** A stopwatch rings after every so many seconds. 0 is never. */
  ringEvery: number
  everySound: string
}
const DEFAULTS: Prefs = {
  theme: 'dark', weekStart: 1, hours: 24, from: 0, to: 1440, bar: 'all', sound: 'full', motion: true, sort: 'due', view: 'week', split: 'side',
  palette: [], menu: MENU, welcomed: false, lists: {} as Prefs['lists'], columns: ['due', 'priority', 'area', 'project'], notes: ['own'], types: [], evening: EVENING, noteList: true, timerTab: 'stopwatch', endSound: END_SOUND, ringEvery: 0, everySound: 'small',
}

const KEY = 'yagmi-prefs'
type Loose = Record<string, unknown>
const loose = (v: unknown): Loose => (typeof v === 'object' && v ? (v as Loose) : {})
const TOOLS: Page[] = ['notes', 'journal', 'timers']
/** Reads a menu. Every page ends up in it exactly once, new ones too. */
export function readMenu(raw: unknown): Menu {
  const m = loose(raw), names = loose(m.names), hidden = Array.isArray(m.hidden) ? (m.hidden as unknown[]) : [], seen = new Set<unknown>(['settings'])
  const pages = (v: unknown) => (Array.isArray(v) ? v : []).filter((p): p is Page => PAGES.includes(p) && !seen.has(p) && !!seen.add(p))
  const list: unknown[] = Array.isArray(m.items) ? m.items : []
  if (!list.length) return MENU
  const items: Menu['items'] = list.flatMap((x): Menu['items'] => (typeof x === 'string' ? pages([x]) : loose(x).id ? [{ id: String(loose(x).id), name: String(loose(x).name ?? ''), pages: pages(loose(x).pages) }] : []))
  // Pages that are new come last.
  const missing: Page[] = PAGES.filter(p => !seen.has(p)), tools = missing.filter(p => TOOLS.includes(p)), rest = missing.filter(p => !TOOLS.includes(p)), home = items.find((x): x is MenuGroup => typeof x !== 'string' && x.id === 'tools')
  if (home) home.pages.push(...tools)
  else if (tools.length) items.push({ id: 'tools', name: 'Tools', pages: tools })
  return { items: [...items, ...rest], names: Object.fromEntries(PAGES.flatMap(p => (typeof names[p] === 'string' ? [[p, names[p]]] : []))), hidden: PAGES.filter(p => p !== 'today' && (hidden.includes(p))) }
}
/** What each list shows. */
function readLists(r: Loose): Prefs['lists'] {
  const lists = loose(r.lists)
  const one = (kind: ListKind): ListPrefs => {
    const l = loose(lists[kind])
    const all = l.all ? { ...readQuery(kind, l.all), where: [] } : PLAIN[kind]
    const views: SavedView[] = Array.isArray(l.views) ? l.views.filter(v => loose(v).id).map(v => ({ ...readQuery(kind, v), id: String(v.id), name: String(v.name ?? '') || 'View' })) : READY[kind]
    // Views from before anything could be pending get the one that shows it.
    if (Array.isArray(l.views) && !('timerTab' in r) && (kind === 'tasks' || kind === 'projects') && !views.some(v => v.id === PENDING_VIEW.id)) views.push(PENDING_VIEW)
    return { all, views, query: l.query ? readQuery(kind, l.query) : all, view: views.some(v => v.id === l.view) ? String(l.view) : null }
  }
  return { tasks: one('tasks'), projects: one('projects'), goals: one('goals'), habits: one('habits'), journal: one('journal'), logs: one('logs') }
}
/** Keeps only what has the right shape, so that an old or edited copy can't break the app. */
export function clean(raw: unknown): Prefs {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>, out = { ...DEFAULTS } as Record<string, unknown>
  for (const [k, d] of Object.entries(DEFAULTS)) if (r[k] !== undefined && typeof r[k] === typeof d && Array.isArray(r[k]) === Array.isArray(d) && r[k] !== null) out[k] = r[k]
  const p = out as unknown as Prefs
  p.menu = readMenu(r.menu)
  p.lists = readLists(r)
  p.columns = Array.isArray(r.columns) ? COLUMNS.filter(c => (r.columns as unknown[]).includes(c)) : DEFAULTS.columns
  p.notes = p.notes.filter(k => NOTE_KINDS.includes(k))
  // Before there was a filter, one's own notes were always shown.
  if (!('noteList' in r) && !p.notes.includes('own')) p.notes = ['own', ...p.notes]
  p.types = [...new Set(p.types.filter(t => typeof t === 'string'))]
  p.evening = EVENING.filter(t => p.evening.includes(t))
  p.palette = p.palette.filter(c => /^#[0-9a-f]{6}$/i.test(c))
  if (!TIMER_TABS.includes(p.timerTab)) p.timerTab = 'stopwatch'
  if (!(p.ringEvery >= 0)) p.ringEvery = 0
  if (p.theme !== 'light') p.theme = 'dark'
  if (r.sound === false) p.sound = 'none'
  if (!['none', 'minimal', 'full'].includes(p.sound)) p.sound = 'full'
  if (p.weekStart !== 0) p.weekStart = 1
  if (p.hours !== 12) p.hours = 24
  if (!(p.from >= 0 && p.to <= 1440 && p.to - p.from >= 60)) { p.from = 0; p.to = 1440 }
  return p
}
function read(): Prefs {
  try {
    return clean(JSON.parse((desk ? desk.settings : localStorage.getItem(KEY)) ?? 'null'))
  } catch { return clean(null) }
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
  // In the Linux app they are part of the vault, see vault.ts.
  if (!desk) try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* private mode */ }
  apply()
  listeners.forEach(l => l())
}
/** From a backup, on a device where nothing was chosen yet. */
export function adoptPrefs(raw: unknown) {
  let own = null
  try { own = desk ? desk.settings : localStorage.getItem(KEY) } catch { /* private mode */ }
  if (raw && !own) setPrefs(clean(raw))
}
export const watchPrefs = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const usePrefs = () => useSyncExternalStore(watchPrefs, getPrefs)
