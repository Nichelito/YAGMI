import { dayKey, toDate } from './dates'
import { COLORS, DEFAULT_AREAS, TABLES, type Synced, type TableName } from './types'

/** Records in `incoming` that are new, or newer than what we hold. The latest edit wins. */
export function newer<T extends Synced>(current: T[], incoming: T[]): T[] {
  const have = new Map(current.map(r => [r.id, r.updatedAt]))
  return incoming.filter(r => r.updatedAt > (have.get(r.id) ?? -1))
}

// ---- Older versions of the data, step by step. Edit times are kept. ----

type Raw = Record<string, unknown>
export type RawData = Record<string, Raw[]>
export function upgradeV1(old: RawData): RawData {
  const key = (h: Raw) => `${h.createdDay} ${h.id}`
  return {
    areas: DEFAULT_AREAS as unknown as Raw[],
    habits: [...old.habits].sort((a, b) => (key(a) < key(b) ? -1 : 1)).map(({ days, ...h }, order) => ({ ...h, icon: '', areaId: null, order, schedule: { kind: 'days', days }, levels: null })),
    checkins: old.checkins.map(c => ({ ...c, level: 2, amount: null })),
    tasks: old.tasks.map(t => ({ ...t, areaId: null })),
  }
}
export function upgradeV2(old: RawData): RawData {
  const learning = DEFAULT_AREAS.find(a => a.id === 'learning')!
  const known = old.areas.some(a => a.id === learning.id || (!a.deleted && String(a.name).trim().toLowerCase() === 'learning'))
  return {
    areas: known ? old.areas : [...old.areas, learning as unknown as Raw],
    habits: old.habits.map(({ levels, dreamId: _, ...h }) => {
      const l = levels as { unit: string; amounts: number[] } | null
      return { ...h, measure: l && { unit: l.unit, target: l.amounts[1], levels: { min: l.amounts[0], bonus: l.amounts[2] } } }
    }),
    checkins: old.checkins,
    tasks: old.tasks.map(t => ({ ...t, projectId: null, priority: 0, span: 'day', start: null, minutes: 60, isProject: false, goalId: null })),
    goals: [], goalLogs: [],
  }
}
/** Dreams written on goals become visions. Habits become Musts, with dated rules. */
export function upgradeV3(old: RawData): RawData {
  const live = old.goals.filter(g => !g.deleted), name = (g: Raw) => String(g.dream ?? '').trim(), slug = (s: string) => `vision-${s.toLowerCase()}`
  const names = [...new Map(live.filter(g => name(g)).reverse().map(g => [slug(name(g)), name(g)])).entries()].reverse()
  const visions: Raw[] = names.map(([id, n], order) => {
    const mine = live.filter(g => slug(name(g)) === id), areas = new Set(mine.map(g => g.areaId)), first = mine[0]
    return { id, name: n, text: '', image: null, order, icon: '⭐', color: COLORS[order % COLORS.length], areaId: areas.size === 1 ? first.areaId : null, createdDay: first.createdDay, doneDay: null, updatedAt: Math.max(...mine.map(g => g.updatedAt as number)), deleted: false }
  })
  const ALL = [0, 1, 2, 3, 4, 5, 6]
  return {
    areas: old.areas, checkins: old.checkins, visions, images: [], profile: [],
    goals: old.goals.map(({ dream: _, ...g }) => {
      const vision = visions.find(v => v.id === slug(name({ dream: _ })))
      return { ...g, visionId: vision?.id ?? null, override: !!vision && vision.areaId !== g.areaId, icon: '', color: '', doneDay: null, doneValue: null }
    }),
    goalLogs: old.goalLogs.map(l => ({ ...l, fed: 0 })),
    habits: old.habits.map(({ schedule, measure, color, ...h }) => {
      const s = schedule as { kind: string; days: number[]; times: number }
      const every = s.kind === 'days' ? { kind: 'day', days: s.days } : s.kind === 'week' ? { kind: 'week', days: ALL, times: s.times, anchor: 1 } : { kind: 'month', days: ALL, dates: null, times: s.times }
      return {
        ...h, color: COLORS[(color as number) % COLORS.length], visionId: null, goalId: null, override: false, moment: 'any', endDay: null, feeds: [],
        rules: [{ from: h.createdDay, must: true, every, measure: measure ? { ...(measure as Raw), per: 'time' } : null }],
      }
    }),
    // A task whose area differs from that of its project or goal keeps its own.
    tasks: old.tasks.map(t => {
      const from = t.projectId ? old.tasks.find(p => p.id === t.projectId) : old.goals.find(g => g.id === t.goalId)
      return { ...t, visionId: null, icon: '', color: '', override: !!from && !!t.areaId && t.areaId !== from.areaId, persistent: false, missed: [] }
    }),
  }
}

/**
 * Goals that were continued as a second goal become one goal with stages. Life areas that were never edited take their
 * new names and emojis, and Spirituality joins them.
 */
export function upgradeV4(old: RawData): RawData {
  const now = new Map(DEFAULT_AREAS.map(a => [a.id, a])), untouched = (a: Raw) => a.updatedAt === 0 && now.has(a.id as string)
  const areas = old.areas.map(a => (untouched(a) ? (now.get(a.id as string) as unknown as Raw) : now.has(a.id as string) ? a : { ...a, order: (a.order as number) + 1 }))
  const known = old.areas.some(a => a.id === 'spirituality' || (!a.deleted && String(a.name).trim().toLowerCase() === 'spirituality'))
  const goals: Raw[] = old.goals.map(g => ({ ...g, stages: [] })), logs = [...old.goalLogs], moved = new Map<unknown, unknown>()
  const live = goals.filter(g => !g.deleted).sort((a, b) => String(a.createdDay).localeCompare(String(b.createdDay)))
  for (const next of live) {
    // "Go further" always left a note of the starting value on the day it created the next goal.
    const start = logs.find(l => l.goalId === next.id && l.day === next.createdDay && l.value === next.from && !l.deleted)
    const before = start && live.find(g => g !== next && !g.deleted && g.doneDay === next.createdDay && g.doneValue === next.from && g.unit === next.unit && g.visionId === next.visionId)
    if (!before) continue
    next.stages = [...(before.stages as Raw[]), { from: before.from, start: before.createdDay, target: before.target, due: before.due, value: before.doneValue, day: before.doneDay }]
    before.deleted = true
    before.updatedAt = (before.updatedAt as number) + 1
    moved.set(before.id, next.id)
    for (const l of old.goalLogs.concat(logs.filter(x => !old.goalLogs.includes(x))))
      if (l.goalId === before.id && !l.deleted && String(l.day) < String(next.createdDay)) logs.push({ ...l, id: `${next.id}:${l.day}`, goalId: next.id, fed: 0 })
  }
  const to = (id: unknown) => { while (moved.has(id)) id = moved.get(id); return id }
  return {
    ...old, areas: known ? areas : [...areas, now.get('spirituality') as unknown as Raw], goals, goalLogs: logs, notes: [],
    habits: old.habits.map(h => ({ ...h, goalId: to(h.goalId) })), tasks: old.tasks.map(t => ({ ...t, goalId: to(t.goalId), frog: null })),
  }
}

// ---- Checking a backup file ----

const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => Number.isFinite(v)
const bool = (v: unknown) => typeof v === 'boolean'
const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dayKey(toDate(v)) === v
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
    bool(t.isProject) && bool(t.persistent) && id(t.projectId) && id(t.goalId) && id(t.visionId) && bool(t.override) && maybeDay(t.frog) && list(t.missed, m => obj(m) && day(m.from) && day(m.to)),
  goals: g => look(g) && str(g.name) && id(g.visionId) && bool(g.override) && str(g.unit) && num(g.from) && num(g.target) && day(g.createdDay) && day(g.due) && maybeDay(g.doneDay) && orNull(num)(g.doneValue) &&
    list(g.stages, s => obj(s) && num(s.from) && day(s.start) && num(s.target) && day(s.due) && num(s.value) && day(s.day)),
  notes: n => str(n.text) && bool(n.pinned) && num(n.createdAt) && num(n.editedAt) && orNull(l => obj(l) && ['visions', 'goals', 'habits', 'tasks'].includes(l.table as string) && str(l.id))(n.link),
  goalLogs: l => str(l.goalId) && day(l.day) && num(l.value) && num(l.fed),
}
export const VERSION = 5
const V4 = ['areas', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs', 'visions', 'images', 'profile']
const HELD: Record<number, readonly string[]> = { 1: ['habits', 'checkins', 'tasks'], 2: ['areas', 'habits', 'checkins', 'tasks'], 3: ['areas', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs'], 4: V4, 5: TABLES }

/** Reads a backup file from any version. Throws if it isn't one, before anything is written. */
export function parseBackup(text: string): { tables: Record<TableName, Synced[]>; prefs: unknown } {
  const bad = new Error('This file is not a YAGMI backup. Nothing was changed.')
  let f: unknown
  try { f = JSON.parse(text) } catch { throw bad }
  if (!obj(f) || f.app !== 'yagmi' || !Number.isInteger(f.version) || (f.version as number) < 1) throw bad
  const version = f.version as number
  if (version > VERSION) throw new Error('This backup comes from a newer version of YAGMI. Reload the page to update, then try again.')
  let d = f as RawData
  if (!HELD[version].every(k => Array.isArray(d[k]) && d[k].every(base))) throw bad
  try {
    if (version < 2) d = upgradeV1(d)
    if (version < 3) d = upgradeV2(d)
    if (version < 4) d = upgradeV3(d)
    if (version < 5) d = upgradeV4(d)
  } catch { throw bad }
  if (!TABLES.every(k => d[k].every(VALID[k]))) throw bad
  return { tables: Object.fromEntries(TABLES.map(k => [k, d[k]])) as unknown as Record<TableName, Synced[]>, prefs: f.prefs }
}
