import { addDays, monthName, monthOf, weekOf } from './dates'
import { habitRate, ownOf, ruleNow, streak } from './habits'
import { isComplete } from './journal'
import { ownerOf } from './notes'
import { goalIcon, goalOf, goalState, lookOf, placed, resting, visionOf, withId } from './plan'
import { logName } from './timelogs'
import type { Data, Entry, Goal, Habit, LogLink, Moment, Task, TimeLog } from './types'

// One way to filter, sort and group for every list in the app.

export type ListKind = 'projects' | 'tasks' | 'goals' | 'habits' | 'journal' | 'logs'
export interface Items { projects: Task; tasks: Task; goals: Goal; habits: Habit; journal: Entry; logs: TimeLog }
/** `field` is any of `values`, or none of them. An empty value stands for "nothing set". */
export interface Condition { field: string; not: boolean; values: string[] }
export interface Order { field: string; down: boolean }
/** `where` holds groups of conditions. Within a group all must fit, and one fitting group is enough. */
export interface Query { where: Condition[][]; sort: Order[]; group: string | null }
export interface SavedView extends Query { id: string; name: string }

export interface Value { id: string; name: string; icon?: string }
interface Field<T> {
  name: string
  /** Fields with values can be filtered and grouped by. */
  values?: (data: Data, today: string) => Value[]
  of?: (x: T, data: Data, today: string) => string
  /** For what can have several values at once. One that fits is enough. */
  ofAll?: (x: T, data: Data, today: string) => string[]
  /** Fields with a rank can be sorted by. Null goes last, whichever way. */
  rank?: (x: T, data: Data, today: string) => string | number | null
}
type Fields<T> = Record<string, Field<T>>

export const MOMENTS: readonly (readonly [Moment, string, string])[] = [['morning', '🌅', 'Morning'], ['day', '☀️', 'Day'], ['evening', '🌇', 'Evening'], ['night', '🌙', 'Night'], ['any', '', 'Any time']]
const order = (list: { id: string }[], id: string | null | undefined) => { const i = list.findIndex(x => x.id === id); return i < 0 ? null : i }
const areaOf = (data: Data, x: Task | Goal | Habit) => lookOf(data, x).areaId ?? ''
const area: Field<Task | Goal | Habit> = {
  name: 'Area', values: d => [...d.areas.map(a => ({ id: a.id, name: a.name, icon: a.icon })), { id: '', name: 'No area' }], of: (x, d) => areaOf(d, x), rank: (x, d) => order(d.areas, areaOf(d, x)),
}
const vision: Field<Task | Goal | Habit> = {
  name: 'Vision', values: d => [...d.visions.filter(v => !v.doneDay).map(v => ({ id: v.id, name: v.name, icon: v.icon })), { id: '', name: 'No vision' }], of: (x, d) => visionOf(d, x)?.id ?? '', rank: (x, d) => order(d.visions, visionOf(d, x)?.id),
}
const goal: Field<Task | Habit> = {
  name: 'Goal', values: d => [...d.goals.filter(g => !g.doneDay).map(g => ({ id: g.id, name: g.name, icon: goalIcon(g) })), { id: '', name: 'No goal' }], of: (x, d) => goalOf(d, x)?.id ?? '', rank: (x, d) => goalOf(d, x)?.name.toLowerCase() ?? null,
}
const priority: Field<Task> = { name: 'Priority', values: () => [{ id: '3', name: 'High' }, { id: '2', name: 'Medium' }, { id: '1', name: 'Low' }, { id: '0', name: 'No priority' }], of: t => String(t.priority), rank: t => -t.priority }
const DUE: Value[] = [{ id: 'overdue', name: 'Overdue' }, { id: 'today', name: 'Today' }, { id: 'tomorrow', name: 'Tomorrow' }, { id: 'soon', name: 'Next 7 days' }, { id: 'later', name: 'Later' }, { id: '', name: 'No date' }]
const bucket = (day: string | null, late: boolean, today: string) => (!day ? '' : late ? 'overdue' : day <= today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : day <= addDays(today, 7) ? 'soon' : 'later')
const taskDue = (t: Task, today: string) => { if (t.isProject) return bucket(t.day, !!t.day && t.day < today, today); const p = placed(t, today); return t.span === 'week' && p.day === weekOf(today) && !p.late ? 'soon' : bucket(p.day, p.late, today) }
const due: Field<Task> = { name: 'Due date', values: () => DUE, of: (t, _, today) => (t.doneDay ? '' : taskDue(t, today)), rank: t => (t.day ? `${t.day} ${String(t.start ?? 9999).padStart(4, '0')}` : null) }
const name = <T,>(of: (x: T) => string): Field<T> => ({ name: 'Name', rank: x => of(x).toLowerCase() })
const status: Field<Task> = { name: 'Status', values: () => [{ id: 'active', name: 'Active' }, { id: 'pending', name: 'Pending', icon: '⏳' }], of: (t, d) => (resting(d.tasks, t) ? 'pending' : 'active'), rank: (t, d) => (resting(d.tasks, t) ? 1 : 0) }
/** What a log was for, looked up through its links. */
const through = (pick: (l: LogLink, x: Task | Goal | Habit | null, d: Data) => string | null | undefined) => (l: TimeLog, d: Data): string[] => {
  const all = l.links.map(k => pick(k, (k.table === 'tasks' ? withId(d.tasks, k.id) : k.table === 'goals' ? withId(d.goals, k.id) : k.table === 'habits' ? (withId(d.habits, k.id) ?? withId(d.pastHabits, k.id)) : null) ?? null, d) ?? '')
  return all.length ? [...new Set(all)] : ['']
}
const logVision = through((k, x, d) => (k.table === 'visions' ? withId(d.visions, k.id)?.id : x && visionOf(d, x)?.id)), logGoal = through((k, x, d) => (k.table === 'goals' ? k.id : x && 'goalId' in x ? goalOf(d, x)?.id : ''))
const logArea = through((k, x, d) => (k.table === 'visions' ? withId(d.visions, k.id)?.areaId : x && lookOf(d, x).areaId)), logProject = through((k, x) => (x && 'isProject' in x ? (x.isProject ? k.id : x.projectId) : ''))
const kinds = (l: LogLink, x: Task | Goal | Habit | null) => (l.table === 'tasks' ? (x && 'isProject' in x && x.isProject ? 'projects' : 'tasks') : l.table)
const taskName = name<Task>(t => t.title), created: Field<Task> = { name: 'Created', rank: t => t.createdAt }

const FIELDS: { [K in ListKind]: Fields<Items[K]> } = {
  tasks: {
    due, priority, status, area, vision, goal,
    project: { name: 'Project', values: d => [...d.tasks.filter(p => p.isProject && !p.doneDay).map(p => ({ id: p.id, name: p.title, icon: p.icon })), { id: '', name: 'No project' }], of: t => t.projectId ?? '', rank: (t, d) => withId(d.tasks, t.projectId)?.title.toLowerCase() ?? null },
    name: taskName, created,
  },
  projects: {
    due, priority, status, area, vision, goal,
    kind: { name: 'Kind', values: () => [{ id: 'project', name: 'Project' }, { id: 'list', name: 'Persistent list' }], of: p => (p.persistent ? 'list' : 'project') },
    progress: { name: 'Progress', rank: (p, d) => { const s = d.tasks.filter(t => t.projectId === p.id); return s.length ? s.filter(t => t.doneDay).length / s.length : null } },
    name: taskName, created,
  },
  goals: {
    area, vision,
    status: { name: 'Status', values: () => ['reached', 'late', 'behind', 'on track'].map(id => ({ id, name: { reached: 'Reached', late: 'Past its date', behind: 'Behind pace', 'on track': 'On track' }[id]! })), of: (g, d, today) => goalState(d, g, today).status },
    due: { name: 'Date', values: () => DUE.filter(x => x.id !== ''), of: (g, _, today) => bucket(g.due, g.due < today, today), rank: g => g.due },
    progress: { name: 'Progress', rank: (g, d, today) => goalState(d, g, today).portion }, name: name(g => g.name),
  },
  habits: {
    manual: { name: 'My own order', rank: h => h.order },
    moment: { name: 'Time of day', values: () => MOMENTS.map(([id, icon, n]) => ({ id, icon, name: n })), of: h => h.moment, rank: h => MOMENTS.findIndex(m => m[0] === h.moment) },
    area, vision, goal,
    must: { name: 'Importance', values: () => [{ id: 'must', name: 'Must' }, { id: 'nice', name: 'Nice-to' }], of: h => (ruleNow(h).must ? 'must' : 'nice'), rank: h => (ruleNow(h).must ? 0 : 1) },
    every: { name: 'How often', values: () => [{ id: 'day', name: 'Daily' }, { id: 'week', name: 'Weekly' }, { id: 'month', name: 'Monthly' }, { id: 'every', name: 'Every few days' }], of: h => ruleNow(h).every.kind, rank: h => ['day', 'every', 'week', 'month'].indexOf(ruleNow(h).every.kind) },
    streak: { name: 'Streak', rank: (h, d, today) => streak(h, ownOf(d.checkins, h.id), today).current }, kept: { name: 'Kept, 30 days', rank: (h, d, today) => habitRate(h, ownOf(d.checkins, h.id), today) },
    name: name(h => h.name),
  },
  // The day an entry is about, never the day it was written.
  journal: {
    day: { name: 'Date', values: () => [{ id: 'today', name: 'Today' }, { id: 'week', name: 'Last 7 days' }, { id: 'month', name: 'Last 30 days' }, { id: 'older', name: 'Older' }], of: (e, _, today) => (e.day >= today ? 'today' : e.day > addDays(today, -7) ? 'week' : e.day > addDays(today, -30) ? 'month' : 'older'), rank: e => e.day },
    month: { name: 'Month', values: d => [...new Set([...d.entries, ...d.entryTrash].map(e => monthOf(e.day)).sort().reverse())].map(m => ({ id: m, name: monthName(m) })), of: e => monthOf(e.day) },
    type: {
      name: 'Type', values: d => { const known = d.templates.map(t => ({ id: t.id, name: t.name, icon: t.icon })); return [...known, ...[...new Map([...d.entries, ...d.entryTrash].filter(e => !known.some(t => t.id === e.templateId)).map(e => [e.templateId, { id: e.templateId, name: e.name, icon: e.icon }])).values()]] },
      of: e => e.templateId, rank: e => e.name.toLowerCase(),
    },
    status: { name: 'Status', values: () => [{ id: 'complete', name: 'Complete' }, { id: 'incomplete', name: 'Incomplete' }], of: e => (isComplete(e) ? 'complete' : 'incomplete'), rank: e => (isComplete(e) ? 1 : 0) },
  },
  logs: {
    day: { name: 'Date', values: () => [{ id: 'today', name: 'Today' }, { id: 'week', name: 'Last 7 days' }, { id: 'month', name: 'Last 30 days' }, { id: 'older', name: 'Older' }], of: (l, _, today) => (l.day >= today ? 'today' : l.day > addDays(today, -7) ? 'week' : l.day > addDays(today, -30) ? 'month' : 'older'), rank: l => `${l.day} ${String(l.start ?? 0).padStart(4, '0')}` },
    month: { name: 'Month', values: d => [...new Set(d.timeLogs.map(l => monthOf(l.day)))].sort().reverse().map(m => ({ id: m, name: monthName(m) })), of: l => monthOf(l.day) },
    item: {
      name: 'Linked to', values: d => { const all = new Map<string, Value>(); for (const l of d.timeLogs) for (const k of l.links) { const id = `${k.table}:${k.id}`, o = ownerOf(d, k); if (!all.has(id)) all.set(id, { id, name: o?.name ?? k.name, icon: o?.icon ?? k.icon }) } return [...[...all.values()].sort((a, b) => a.name.localeCompare(b.name)), { id: '', name: 'Nothing' }] },
      ofAll: l => (l.links.length ? l.links.map(k => `${k.table}:${k.id}`) : ['']), rank: (l, d) => { const k = l.links[0]; return k ? (ownerOf(d, k)?.name ?? k.name).toLowerCase() : null },
    },
    what: { name: 'Kind of item', values: () => [{ id: 'habits', name: 'Habit' }, { id: 'tasks', name: 'Task' }, { id: 'projects', name: 'Project' }, { id: 'goals', name: 'Goal' }, { id: 'visions', name: 'Vision' }, { id: '', name: 'Nothing' }], ofAll: through((k, x) => kinds(k, x)) },
    area: { name: 'Area', values: d => area.values!(d, ''), ofAll: logArea }, vision: { name: 'Vision', values: d => vision.values!(d, ''), ofAll: logVision }, goal: { name: 'Goal', values: d => goal.values!(d, ''), ofAll: logGoal },
    project: { name: 'Project', values: d => [...d.tasks.filter(p => p.isProject && !p.doneDay).map(p => ({ id: p.id, name: p.title, icon: p.icon })), { id: '', name: 'No project' }], ofAll: logProject },
    source: { name: 'Timed with', values: d => [...new Map(d.timeLogs.map(l => { const n = logName(l); return [n, { id: n, name: n, icon: l.icon }] })).values()].sort((a, b) => a.name.localeCompare(b.name)), of: l => logName(l), rank: l => logName(l).toLowerCase() },
    time: { name: 'Time spent', rank: l => l.seconds },
  },
}
const field = <K extends ListKind>(kind: K, id: string) => (Object.hasOwn(FIELDS[kind], id) ? (FIELDS[kind][id] as Field<Items[K]>) : null)
const list = (kind: ListKind, has: (f: Field<never>) => unknown): Value[] => Object.entries(FIELDS[kind]).filter(([, f]) => has(f as Field<never>)).map(([id, f]) => ({ id, name: f.name }))
export const filterFields = (kind: ListKind) => list(kind, f => f.values)
export const groupFields = (kind: ListKind) => list(kind, f => f.values)
export const sortFields = (kind: ListKind) => list(kind, f => f.rank)
export const fieldName = (kind: ListKind, id: string) => field(kind, id)?.name ?? ''
/** What can be chosen for a field. Something completed is only offered while it is still chosen. */
export function valuesOf(kind: ListKind, id: string, data: Data, today: string, chosen: string[] = []): Value[] {
  const all = field(kind, id)?.values?.(data, today) ?? [], missing = chosen.filter(c => !all.some(v => v.id === c))
  const old = missing.flatMap(c => { const g = data.goals.find(x => x.id === c), v = data.visions.find(x => x.id === c), p = data.tasks.find(x => x.id === c); return g ? [{ id: c, name: g.name, icon: goalIcon(g) }] : v ? [{ id: c, name: v.name, icon: v.icon }] : p ? [{ id: c, name: p.title }] : [] })
  return [...all.slice(0, -1), ...old, ...all.slice(-1)]
}

/** Conditions without a chosen value are still being written, so they don't hide anything. */
const ready = (q: Query) => q.where.map(g => g.filter(c => c.values.length)).filter(g => g.length)
export const conditions = (q: Query) => ready(q).reduce((n, g) => n + g.length, 0)
export function matches<K extends ListKind>(kind: K, x: Items[K], q: Query, data: Data, today: string): boolean {
  const groups = ready(q)
  return !groups.length || groups.some(g => g.every(c => { const f = field(kind, c.field), own = f?.ofAll?.(x, data, today) ?? (f?.of && [f.of(x, data, today)]); return !own || own.some(v => c.values.includes(v)) !== c.not }))
}
export function sorted<K extends ListKind>(kind: K, items: Items[K][], by: Order[], data: Data, today: string): Items[K][] {
  const ranks = by.flatMap(o => { const f = field(kind, o.field); return f?.rank ? [{ sign: o.down ? -1 : 1, of: new Map(items.map(x => [x, f.rank!(x, data, today)])) }] : [] })
  return [...items].sort((a, b) => {
    for (const r of ranks) {
      const x = r.of.get(a)!, y = r.of.get(b)!
      if (x === y) continue
      if (x === null || y === null) return x === null ? 1 : -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * r.sign
    }
    return 0
  })
}
export interface Section<T> { id: string; name: string; icon: string; items: T[] }
/** The groups of a list, in a fixed order, empty ones included. Without grouping there is a single nameless one. */
export function grouped<K extends ListKind>(kind: K, items: Items[K][], by: string | null, data: Data, today: string): Section<Items[K]>[] {
  const f = by ? field(kind, by) : null
  const of = f?.ofAll ? (x: Items[K]) => f.ofAll!(x, data, today) : f?.of && ((x: Items[K]) => [f.of!(x, data, today)])
  if (!of || !by) return [{ id: 'all', name: '', icon: '', items }]
  const at = new Map<string, Items[K][]>()
  // Something with several values is in each of their groups.
  for (const x of items) for (const v of of(x)) { at.set(v, [...(at.get(v) ?? []), x]) }
  return valuesOf(kind, by, data, today, [...at.keys()]).map(v => ({ id: v.id, name: v.name, icon: v.icon ?? '', items: at.get(v.id) ?? [] }))
}

const one = (field: string, down = false): Order => ({ field, down }), is = (field: string, ...values: string[]): Condition => ({ field, not: false, values })
export const PLAIN: Record<ListKind, Query> = {
  tasks: { where: [], sort: [one('due'), one('priority')], group: 'due' }, projects: { where: [], sort: [one('due'), one('priority')], group: null },
  goals: { where: [], sort: [one('due')], group: 'vision' }, habits: { where: [], sort: [one('manual')], group: 'moment' },
  journal: { where: [], sort: [one('day', true)], group: null }, logs: { where: [], sort: [one('day', true)], group: null },
}
/** Came later, and is added once to the views of those who already had some. */
export const PENDING_VIEW: SavedView = { id: 'pending', name: 'Pending', where: [[is('status', 'pending')]], sort: [one('due'), one('priority')], group: null }
/** Views to start with. They can be renamed or deleted like any other. */
export const READY: Record<ListKind, SavedView[]> = {
  tasks: [
    { id: 'hot', name: 'Overdue or high priority', where: [[is('due', 'overdue')], [is('priority', '3')]], sort: [one('due'), one('priority')], group: null },
    { id: 'loose', name: 'Not linked to a goal', where: [[is('goal', '')]], sort: [one('created', true)], group: null },
    { id: 'by-goal', name: 'By goal', where: [], sort: [one('due'), one('priority')], group: 'goal' }, PENDING_VIEW,
  ],
  projects: [
    { id: 'soon', name: 'Due within a week', where: [[is('due', 'overdue', 'today', 'tomorrow', 'soon')]], sort: [one('due')], group: null },
    { id: 'by-area', name: 'By area', where: [], sort: [one('priority'), one('due')], group: 'area' }, PENDING_VIEW,
  ],
  goals: [{ id: 'behind', name: 'Needs a push', where: [[is('status', 'behind', 'late')]], sort: [one('due')], group: null }],
  habits: [
    { id: 'musts', name: 'Musts only', where: [[is('must', 'must')]], sort: [one('kept')], group: null },
    { id: 'loose', name: 'Not linked to anything', where: [[is('goal', ''), is('vision', '')]], sort: [one('manual')], group: null },
  ],
  journal: [{ id: 'by-month', name: 'By month', where: [], sort: [one('day', true)], group: 'month' }, { id: 'by-type', name: 'By type', where: [], sort: [one('day', true)], group: 'type' }],
  logs: [{ id: 'by-item', name: 'By item', where: [], sort: [one('day', true)], group: 'item' }, { id: 'by-month', name: 'By month', where: [], sort: [one('day', true)], group: 'month' }],
}
/** Reads a query from storage. Anything that isn't one falls back to the plain list. */
export function readQuery(kind: ListKind, raw: unknown): Query {
  const r = raw as Query | null, ok = (id: unknown) => typeof id === 'string' && !!field(kind, id)
  if (!r || !Array.isArray(r.where) || !Array.isArray(r.sort)) return PLAIN[kind]
  return {
    where: r.where.filter(Array.isArray).map(g => g.filter(c => c && ok(c.field) && Array.isArray(c.values)).map(c => ({ field: c.field, not: !!c.not, values: c.values.map(String) }))),
    sort: r.sort.filter(o => o && ok(o.field)).map(o => ({ field: o.field, down: !!o.down })), group: ok(r.group) ? r.group : null,
  }
}

/** What changes when an item is dragged into a group. Null when that can't be done by dragging. */
export function groupChange<K extends Exclude<ListKind, 'journal' | 'logs'>>(kind: K, x: Items[K], by: string, to: string, data: Data, today: string): Partial<Items[K]> | null {
  const id = to || null, look = lookOf(data, x), inProject = 'projectId' in x && !!x.projectId
  const change = (): Partial<Task> | Partial<Goal> | Partial<Habit> | null => {
    // Something linked is unlocked, since it no longer matches where its area came from.
    if (by === 'area') return look.source ? { override: true, color: look.color, areaId: id } : { areaId: id }
    if (by === 'vision') return inProject ? null : kind === 'goals' ? { visionId: id } : { visionId: id, goalId: null }
    if (by === 'goal') return inProject ? null : { goalId: id, visionId: null }
    if (by === 'priority') return { priority: Number(to) as Task['priority'] }
    if (by === 'project') return { projectId: id, ...(id && { goalId: null, visionId: null }) }
    if (by === 'kind') return to === 'list' ? { persistent: true, day: null } : { persistent: false }
    if (by === 'moment') return { moment: to as Moment }
    if (by === 'due' && kind !== 'goals') return to === '' ? { day: null, span: 'day', start: null } : to === 'today' || to === 'tomorrow' ? { day: to === 'today' ? today : addDays(today, 1), span: 'day' } : null
    return null
  }
  return change() as Partial<Items[K]> | null
}
