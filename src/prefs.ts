import { useSyncExternalStore } from 'react'
import { PLAIN, readQuery, READY, setCalendar, type ListKind, type Query, type SavedView, type TaskSort } from './logic'

// How the app looks and behaves on this device. Kept outside the database so that it is known before the first paint.
export type BarMode = 'all' | 'habits' | 'split'
export type CalendarView = 'day' | 'week' | 'month' | 'quarter'
export const PAGES = ['today', 'dashboard', 'projects', 'tasks', 'calendar', 'vision', 'goals', 'habits', 'notes', 'settings'] as const
export type Page = (typeof PAGES)[number]
export interface MenuGroup { id: string; name: string; pages: Page[] }
/** Pages and groups of pages, in order. Settings has its own button, so it isn't part of this. */
export interface Menu { items: (Page | MenuGroup)[]; names: Partial<Record<Page, string>>; hidden: Page[] }
export const MENU: Menu = {
  items: ['today', 'dashboard', { id: 'activity', name: 'Activity', pages: ['projects', 'tasks', 'calendar'] }, { id: 'structure', name: 'Structure', pages: ['vision', 'goals', 'habits'] }, { id: 'tools', name: 'Tools', pages: ['notes'] }],
  names: {}, hidden: [],
}
export const COLUMNS = ['due', 'priority', 'area', 'vision', 'goal', 'project'] as const
export type Column = (typeof COLUMNS)[number]
/** `query` is what a list shows now, `view` the saved view it started from, and `all` how the plain list is sorted and grouped. */
export interface ListPrefs { view: string | null; query: Query; all: Query; views: SavedView[] }
export const NOTE_KINDS = ['tasks', 'projects', 'goals', 'habits'] as const
export type NoteKind = (typeof NOTE_KINDS)[number]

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
  sort: TaskSort
  view: CalendarView
  split: 'side' | 'below'
  palette: string[]
  menu: Menu
  welcomed: boolean
  lists: Record<ListKind, ListPrefs>
  columns: Column[]
  /** Whose notes the Notes page shows besides its own. */
  notes: NoteKind[]
}
const DEFAULTS: Prefs = {
  theme: 'dark', weekStart: 1, hours: 24, from: 0, to: 1440, bar: 'all', sound: true, motion: true, sort: 'due', view: 'week', split: 'side',
  palette: [], menu: MENU, welcomed: false, lists: {} as Prefs['lists'], columns: ['due', 'priority', 'area', 'project'], notes: [],
}

const KEY = 'yagmi-prefs'
type Loose = Record<string, unknown>
const loose = (v: unknown): Loose => (typeof v === 'object' && v ? (v as Loose) : {})
/** Reads a menu, or turns one from an earlier version into groups. Every page ends up in it exactly once. */
export function readMenu(raw: unknown): Menu {
  const m = loose(raw), names = loose(m.names), hidden = Array.isArray(m.hidden) ? (m.hidden as unknown[]) : [], seen = new Set<unknown>(['settings'])
  const pages = (v: unknown) => (Array.isArray(v) ? v : []).filter((p): p is Page => PAGES.includes(p) && !seen.has(p) && !!seen.add(p))
  let list: unknown[] = Array.isArray(m.items) ? m.items : []
  if (Array.isArray(m.top)) list = m.top.map(x => (x === 'activity' || x === 'structure' ? { id: x, name: String(names[x] ?? '').trim() || (x === 'activity' ? 'Activity' : 'Structure'), pages: hidden.includes(x) ? [] : m[x] } : x))
  if (!list.length) return MENU
  const items: Menu['items'] = list.flatMap((x): Menu['items'] => (typeof x === 'string' ? pages([x]) : loose(x).id ? [{ id: String(loose(x).id), name: String(loose(x).name ?? ''), pages: pages(loose(x).pages) }] : []))
  // Pages that are new, or whose group was hidden, come last.
  const missing: Page[] = PAGES.filter(p => !seen.has(p)), tools = missing.filter(p => p === 'notes'), rest = missing.filter(p => p !== 'notes'), home = items.find((x): x is MenuGroup => typeof x !== 'string' && x.id === 'tools')
  if (home) home.pages.push(...tools)
  else if (tools.length) items.push({ id: 'tools', name: 'Tools', pages: tools })
  return { items: [...items, ...rest], names: Object.fromEntries(PAGES.flatMap(p => (typeof names[p] === 'string' ? [[p, names[p]]] : []))), hidden: PAGES.filter(p => p !== 'today' && (hidden.includes(p) || (Array.isArray(m.top) && (rest as Page[]).includes(p)))) }
}
/** What each list shows. Earlier versions only knew one way to group habits and one to sort tasks. */
function readLists(r: Loose): Prefs['lists'] {
  const lists = loose(r.lists), before = loose(r.taskList).sort
  const one = (kind: ListKind): ListPrefs => {
    const l = loose(lists[kind])
    let plain = PLAIN[kind]
    if (kind === 'habits' && (r.group === 'manual' || r.group === 'area')) plain = { ...plain, group: r.group === 'area' ? 'area' : null }
    if (kind === 'tasks' && (before === 'priority' || before === 'newest' || before === 'name')) plain = { where: [], group: null, sort: before === 'priority' ? [{ field: 'priority', down: false }, { field: 'due', down: false }] : [{ field: before === 'name' ? 'name' : 'created', down: before === 'newest' }] }
    const all = l.all ? { ...readQuery(kind, l.all), where: [] } : plain
    const views = Array.isArray(l.views) ? l.views.filter(v => loose(v).id).map(v => ({ ...readQuery(kind, v), id: String(v.id), name: String(v.name ?? '') || 'View' })) : READY[kind]
    return { all, views, query: l.query ? readQuery(kind, l.query) : all, view: views.some(v => v.id === l.view) ? String(l.view) : null }
  }
  return { tasks: one('tasks'), projects: one('projects'), goals: one('goals'), habits: one('habits') }
}
/** Keeps only what has the right shape, so that an old or edited copy can't break the app. */
function clean(raw: unknown): Prefs {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>, out = { ...DEFAULTS } as Record<string, unknown>
  for (const [k, d] of Object.entries(DEFAULTS)) if (r[k] !== undefined && typeof r[k] === typeof d && Array.isArray(r[k]) === Array.isArray(d) && r[k] !== null) out[k] = r[k]
  const p = out as unknown as Prefs
  p.menu = readMenu(r.menu)
  p.lists = readLists(r)
  p.columns = Array.isArray(r.columns) ? COLUMNS.filter(c => (r.columns as unknown[]).includes(c)) : DEFAULTS.columns
  p.notes = p.notes.filter(k => NOTE_KINDS.includes(k))
  p.palette = p.palette.filter(c => /^#[0-9a-f]{6}$/i.test(c))
  if (p.theme !== 'light') p.theme = 'dark'
  if (p.weekStart !== 0) p.weekStart = 1
  if (p.hours !== 12) p.hours = 24
  if (!(p.from >= 0 && p.to <= 1440 && p.to - p.from >= 60)) { p.from = 0; p.to = 1440 }
  return p
}
function read(): Prefs {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return clean(JSON.parse(saved))
    // Choices made in earlier versions, which had a key each.
    const old = (k: string) => localStorage.getItem(`yagmi-${k}`)
    return clean({ ...(old('sound') && { sound: old('sound') !== 'off' }), ...(old('motion') && { motion: old('motion') !== 'off' }), ...(old('bar') && { bar: old('bar') }), ...(old('plan') && { view: old('plan') }) })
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
