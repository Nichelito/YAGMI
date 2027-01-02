import { dayKey, toDate } from './dates'
import { TABLES, type Synced, type TableName } from './types'

/** Records in `incoming` that are new, or newer than what we hold. The latest edit wins. */
export function newer<T extends Synced>(current: T[], incoming: T[]): T[] {
  const have = new Map(current.map(r => [r.id, r.updatedAt]))
  return incoming.filter(r => r.updatedAt > (have.get(r.id) ?? -1))
}

type Raw = Record<string, unknown>
const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => Number.isFinite(v)
const bool = (v: unknown) => typeof v === 'boolean'
const realDays = new Set<unknown>()
const day = (v: unknown) => realDays.has(v) || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dayKey(toDate(v)) === v && !!realDays.add(v))
const orNull = (test: (v: unknown) => boolean) => (v: unknown) => v === null || test(v)
const list = (v: unknown, test: (x: unknown) => boolean) => Array.isArray(v) && v.every(test)
const id = orNull(str), maybeDay = orNull(day)
const whole = (from: number, to: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= from && (v as number) <= to
const days = (v: unknown) => list(v, whole(0, 6))
const base = (r: unknown): r is Raw => obj(r) && str(r.id) && num(r.updatedAt) && bool(r.deleted)
/** Colours end up in styles, and pictures in the page, so only their proper forms are let in. */
const color = (v: unknown) => v === '' || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))
const picture = (v: unknown) => typeof v === 'string' && /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]*$/.test(v)
const look = (r: Raw) => str(r.icon) && color(r.color) && id(r.areaId)
const every = (e: unknown) => obj(e) && (
  e.kind === 'day' ? days(e.days) :
  e.kind === 'week' ? days(e.days) && whole(1, 7)(e.times) && whole(0, 6)(e.anchor) :
  e.kind === 'month' ? orNull(days)(e.days) && orNull(v => list(v, whole(1, 31)))(e.dates) && whole(1, 31)(e.times) :
  e.kind === 'every' && whole(1, 3650)(e.n))
const measure = (m: unknown) => obj(m) && str(m.unit) && num(m.target) && (m.per === 'time' || m.per === 'total') && (m.levels === null || (obj(m.levels) && num(m.levels.min) && num(m.levels.bonus)))
const asks = (v: unknown) => Array.isArray(v) && v.length > 0 && list(v, q => obj(q) && str(q.id) && str(q.text) && str(q.hint) && str(q.more) && Array.isArray(q.fields) && q.fields.length > 0 &&
  list(q.fields, f => obj(f) && str(f.id) && (f.kind === 'text' || f.kind === 'number') && str(f.label) && bool(f.required) && num(f.min) && num(f.max) && orNull(num)(f.limit)))
const links = (v: unknown) => list(v, l => obj(l) && ['visions', 'goals', 'habits', 'tasks'].includes(l.table as string) && str(l.id))
/** Steps, and boxes that repeat them: at most one inside another. */
const parts = (v: unknown, deep = 0): boolean => list(v, p => obj(p) && str(p.id) && (p.kind === 'step'
  ? str(p.name) && str(p.icon) && color(p.color) && orNull(whole(1, 359_999))(p.seconds) && bool(p.wait) && str(p.sound) && links(p.links) && bool(p.focus)
  : p.kind === 'repeat' && whole(1, 99)(p.times) && whole(0, 359_999)(p.rest) && deep < 2 && parts(p.items, deep + 1)))
const waiting = (p: unknown) => obj(p) && day(p.since) && str(p.text) && orNull(l => links([l]))(p.link) && maybeDay(p.remind)
const audio = (v: unknown) => typeof v === 'string' && /^data:audio\/(ogg|wav);base64,[A-Za-z0-9+/=]*$/.test(v)
const VALID: Record<TableName, (r: Raw) => boolean> = {
  areas: a => str(a.name) && str(a.icon) && num(a.order),
  visions: v => look(v) && str(v.name) && str(v.text) && id(v.image) && num(v.order) && day(v.createdDay) && maybeDay(v.doneDay),
  images: i => i.deleted === true || picture(i.data),
  profile: p => str(p.name) && str(p.statement) && str(p.text) && str(p.icon) && color(p.color) && id(p.image),
  habits: h => look(h) && str(h.name) && id(h.visionId) && id(h.goalId) && bool(h.override) && num(h.order) && ['any', 'morning', 'day', 'evening', 'night'].includes(h.moment as string) &&
    day(h.createdDay) && maybeDay(h.endDay) && Array.isArray(h.rules) && h.rules.length > 0 && list(h.rules, r => obj(r) && day(r.from) && bool(r.must) && every(r.every) && orNull(measure)(r.measure)) &&
    list(h.feeds, f => obj(f) && str(f.goalId) && day(f.from) && maybeDay(f.to)),
  checkins: c => str(c.habitId) && day(c.day) && whole(0, 3)(c.level) && orNull(num)(c.amount),
  tasks: t => look(t) && str(t.title) && num(t.createdAt) && whole(0, 3)(t.priority) && maybeDay(t.day) && (t.span === 'day' || t.span === 'week') && orNull(num)(t.start) && num(t.minutes) && maybeDay(t.doneDay) &&
    bool(t.isProject) && bool(t.persistent) && id(t.projectId) && id(t.goalId) && id(t.visionId) && bool(t.override) && maybeDay(t.frog) && list(t.missed, m => obj(m) && day(m.from) && day(m.to)) &&
    orNull(waiting)(t.pending) && list(t.waited, w => obj(w) && day(w.from) && day(w.to) && orNull(waiting)(w.was)),
  goals: g => look(g) && str(g.name) && id(g.visionId) && bool(g.override) && str(g.unit) && num(g.from) && num(g.target) && day(g.createdDay) && day(g.due) && maybeDay(g.doneDay) && orNull(num)(g.doneValue) &&
    list(g.stages, s => obj(s) && num(s.from) && day(s.start) && num(s.target) && day(s.due) && num(s.value) && day(s.day)),
  notes: n => str(n.text) && bool(n.pinned) && num(n.createdAt) && num(n.editedAt) && orNull(l => obj(l) && ['visions', 'goals', 'habits', 'tasks'].includes(l.table as string) && str(l.id))(n.link) &&
    orNull(bool)(n.archived) && orNull(num)(n.trashed),
  templates: t => str(t.name) && str(t.subtitle) && str(t.description) && str(t.icon) && color(t.color) && num(t.order) && bool(t.hidden) && num(t.createdAt) && asks(t.questions),
  entries: e => str(e.templateId) && day(e.day) && num(e.createdAt) && str(e.name) && str(e.icon) && color(e.color) && bool(e.done) && asks(e.questions) && obj(e.answers) && Object.values(e.answers).every(v => str(v) || num(v)) &&
    bool(e.archived) && orNull(num)(e.trashed),
  holidays: h => day(h.from) && maybeDay(h.to),
  clock: c => ['stopwatch', 'timer', 'routine'].includes(c.kind as string) && num(c.started) && num(c.ran) && orNull(num)(c.since) && num(c.length) && list(c.laps, num) && links(c.links) && whole(0, 1e6)(c.at) && bool(c.waits) && num(c.rounds) && orNull(num)(c.ended) &&
    obj(c.spent) && Object.values(c.spent).every(num) && (c.kind === 'routine' ? obj(c.routine) && str(c.routine.id) && str(c.routine.name) && str(c.routine.icon) && color(c.routine.color) && str(c.routine.sound) && parts(c.routine.items) && (c.routine.items as unknown[]).length > 0 : c.routine === null),
  routines: r => str(r.name) && str(r.description) && str(r.icon) && color(r.color) && num(r.order) && bool(r.hidden) && id(r.groupId) && num(r.createdAt) && str(r.sound) && links(r.links) && parts(r.items),
  groups: g => str(g.name) && str(g.icon) && num(g.order),
  timeLogs: l => ['stopwatch', 'timer', 'routine', 'hand'].includes(l.kind as string) && str(l.name) && str(l.icon) && id(l.routineId) && day(l.day) && orNull(whole(0, 1439))(l.start) && num(l.seconds) && num(l.rounds) && list(l.laps, num) && num(l.createdAt) &&
    links(l.links) && list(l.links, x => obj(x) && num(x.seconds) && orNull(num)(x.amount) && str(x.name) && str(x.icon)),
  sounds: s => str(s.name) && (s.deleted === true || audio(s.data)),
  goalLogs: l => str(l.goalId) && day(l.day) && num(l.value) && num(l.fed),
}
/** Is this an entry the app can work with? Anything else could stop a whole page from showing. */
export const readable = (table: TableName, r: unknown): boolean => base(r) && VALID[table](r)

/** The version of the data. The first ones were only for trying things out, and are no longer read. */
export const VERSION = 8
/** Brings data from an earlier version to this one. The same is written in desktop/vault.cjs, and a test compares them. */
export function upgrade(version: number, d: Raw): Raw {
  const each = (rows: unknown, f: (r: Raw) => Raw) => (Array.isArray(rows) ? rows.map(r => (obj(r) ? f(r) : r)) : rows)
  if (version < 6) d = { ...d, notes: each(d.notes, n => ({ archived: null, trashed: null, ...n })), templates: d.templates ?? [], entries: d.entries ?? [] }
  // The star was what the Day Score came with. Now that is a calendar.
  if (version < 7) d = { ...d, entries: each(d.entries, e => ({ archived: false, trashed: null, ...e })), templates: each(d.templates, t => (t.id === 'day-score' && t.icon === '⭐' ? { ...t, icon: '📆' } : t)) }
  // Timers, pending tasks and holiday mode.
  if (version < 8) d = { ...d, tasks: each(d.tasks, t => ({ pending: null, waited: [], ...t })), ...Object.fromEntries(['holidays', 'clock', 'routines', 'groups', 'timeLogs', 'sounds'].map(k => [k, d[k] ?? []])) }
  return d
}
/** Reads a backup file. Throws if it isn't one, before anything is written. */
export function parseBackup(text: string): { tables: Record<TableName, Synced[]>; prefs: unknown } {
  const bad = new Error('This file is not a YAGMI backup. Nothing was changed.')
  let d: unknown
  try { d = JSON.parse(text) } catch { throw bad }
  if (!obj(d) || d.app !== 'yagmi' || !Number.isInteger(d.version) || (d.version as number) < 1) throw bad
  if ((d.version as number) > VERSION) throw new Error('This backup comes from a newer version of YAGMI. Reload the page to update, then try again.')
  if ((d.version as number) < 5) throw new Error('This backup comes from an early test version of YAGMI, which can no longer be read. Nothing was changed.')
  const f = upgrade(d.version as number, d)
  if (!TABLES.every(k => Array.isArray(f[k]) && (f[k] as unknown[]).every(r => readable(k, r)))) throw bad
  return { tables: Object.fromEntries(TABLES.map(k => [k, f[k]])) as unknown as Record<TableName, Synced[]>, prefs: f.prefs }
}
