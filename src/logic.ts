// Pure rules: dates, schedules, momentum, streaks, activity, merging. No storage and no UI in here.

export interface Synced { id: string; updatedAt: number; deleted: boolean }
export interface Area extends Synced { name: string; icon: string; order: number }
/** Certain weekdays (0 = Sunday), or a number of days in each week or month, whichever they are. */
export type Schedule = { kind: 'days'; days: number[] } | { kind: 'week' | 'month'; times: number }
/** What a habit counts. Without levels, reaching the target is what makes it done. */
export interface Measure { unit: string; target: number; levels: { min: number; bonus: number } | null }
/** 0 = something was entered, but not enough. 1 = minimum, 2 = target (or simply done), 3 = bonus. */
export type Level = 0 | 1 | 2 | 3
export interface Habit extends Synced {
  name: string
  icon: string
  color: number
  areaId: string | null
  order: number
  schedule: Schedule
  measure: Measure | null
  createdDay: string
}
export interface Checkin extends Synced {
  habitId: string
  day: string
  /** Decided when it is entered, so that editing a habit doesn't rewrite its past. */
  level: Level
  amount: number | null
}
/** 0 = none, 3 = high. */
export type Priority = 0 | 1 | 2 | 3
/** A project is a task that holds other tasks. For a project, `day` is its deadline. */
export interface Task extends Synced {
  title: string
  createdAt: number
  areaId: string | null
  priority: Priority
  /** Planned day, or null while it waits in the inbox. */
  day: string | null
  /** 'week' means some time in the week that starts on `day`. */
  span: 'day' | 'week'
  /** Minutes after midnight, or null for no set time. */
  start: number | null
  minutes: number
  doneDay: string | null
  isProject: boolean
  projectId: string | null
  goalId: string | null
}
export interface Goal extends Synced {
  name: string
  areaId: string | null
  unit: string
  from: number
  target: number
  createdDay: string
  due: string
  /** The bigger thing it is for, in the user's words. Goals with the same dream are shown together. */
  dream: string
}
/** Where a goal stood on a day. */
export interface GoalLog extends Synced { goalId: string; day: string; value: number }
export interface Data { areas: Area[]; habits: Habit[]; checkins: Checkin[]; tasks: Task[]; goals: Goal[]; goalLogs: GoalLog[] }
export const TABLES = ['areas', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs'] as const

// Fixed ids and the oldest possible edit time: two devices agree on them, and any edit wins.
export const DEFAULT_AREAS: Area[] = [['health', 'Health', '💪'], ['relationship', 'Relationship', '❤️'], ['work', 'Work', '💼'], ['fun', 'Fun', '🎈'], ['learning', 'Learning', '📚']]
  .map(([id, name, icon], order) => ({ id, name, icon, order, updatedAt: 0, deleted: false }))

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function toDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function addDays(day: string, n: number): string {
  const d = toDate(day)
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}
export function weekday(day: string): number { return toDate(day).getDay() }
export function range(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
type Period = 'week' | 'month'
/** Weeks start on Monday. */
export const periodStart = (kind: Period, day: string) =>
  kind === 'week' ? addDays(day, -((weekday(day) + 6) % 7)) : `${day.slice(0, 7)}-01`
export function periodEnd(kind: Period, day: string): string {
  if (kind === 'week') return addDays(periodStart(kind, day), 6)
  const d = toDate(day)
  return dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

export function levelFor(m: Measure, amount: number): Level {
  if (m.levels && amount >= m.levels.bonus) return 3
  if (amount >= m.target) return 2
  return m.levels && amount >= m.levels.min ? 1 : 0
}
/** How much of a habit is done, 0 to 1. Anything from the minimum up is a full 1. */
export function portion(h: Habit, c: Checkin | undefined): number {
  if (!c) return 0
  if (c.level) return 1
  return h.measure && c.amount ? Math.min(0.99, c.amount / (h.measure.levels?.min ?? h.measure.target)) : 0
}

export const checkinId = (habitId: string, day: string) => `${habitId}:${day}`
const firstDay = (h: Habit, own: Checkin[]) => own.reduce((a, c) => (c.day < a ? c.day : a), h.createdDay)

/** Where a habit stands on a day: is it expected, and how far along is its week or month? */
export function standing(h: Habit, own: Checkin[], day: string): { due: boolean; count: number; times: number } {
  const s = h.schedule
  if (s.kind === 'days') return { due: s.days.includes(weekday(day)), count: 0, times: 0 }
  const start = periodStart(s.kind, day), end = periodEnd(s.kind, day)
  const inside = own.filter(c => c.level && c.day >= start && c.day <= end)
  const left = s.times - inside.filter(c => c.day !== day).length
  // Only expected once every remaining day is needed, and never in the period it was created in.
  const due = left > 0 && left >= range(day, end).length && firstDay(h, own) <= start
  return { due, count: inside.length, times: s.times }
}

/** Each miss costs this share of momentum. Each day done gains it back towards 100. */
export const PULL = 0.1
const GAIN: Record<Level, number> = { 0: 0, 1: 0.5, 2: 1, 3: 1.5 }

/**
 * Momentum per day, 0 to 100. A miss costs a tenth of what you have, never all of it. Even the
 * minimum raises it, and an unfinished amount keeps it level. Days with nothing expected don't count, and today can only raise it.
 * For "n days a week or month", what is missing is counted when that week or month ends.
 */
export function momentum(habits: Habit[], checkins: Checkin[], today: string): { day: string; value: number }[] {
  if (!habits.length) return []
  const all = habits.map(h => {
    const own = checkins.filter(c => c.habitId === h.id)
    return { s: h.schedule, first: firstDay(h, own), levels: new Map(own.map(c => [c.day, c.level])), count: 0 }
  })
  const start = all.reduce((a, h) => (h.first < a ? h.first : a), all[0].first)
  let value = 0
  return range(start, today).map(day => {
    let change = 0, items = 0
    for (const h of all) {
      if (h.first > day) continue
      const level = h.levels.get(day)
      let counts = level !== undefined
      if (level) change += PULL * GAIN[level] * (100 - value)
      if (h.s.kind === 'days') {
        if (level === undefined && h.s.days.includes(weekday(day))) {
          counts = true
          if (day !== today) change -= PULL * value
        }
      } else {
        const from = periodStart(h.s.kind, day)
        if (day === from) h.count = 0
        if (level) h.count++
        const missing = h.s.times - h.count
        if (day !== today && day === periodEnd(h.s.kind, day) && h.first <= from && missing > 0) {
          counts = true
          change -= (1 - (1 - PULL) ** missing) * value
        }
      }
      if (counts) items++
    }
    if (items) value += change / items
    return { day, value }
  })
}

export interface Streak { current: number; best: number; unit: 'day' | 'week' | 'month' }
/** Counts days done in a row, or weeks or months that reached their number. Any level counts. */
export function streak(h: Habit, own: Checkin[], today: string): Streak {
  const s = h.schedule, first = firstDay(h, own), done = new Set(own.filter(c => c.level).map(c => c.day))
  let current = 0, best = 0
  const step = (met: boolean, excused: boolean) => {
    if (met) best = Math.max(best, ++current)
    else if (!excused) current = 0
  }
  if (s.kind === 'days') {
    for (const d of range(first, today)) step(done.has(d), d === today || !s.days.includes(weekday(d)))
    return { current, best, unit: 'day' }
  }
  for (let p = periodStart(s.kind, first); p <= today; p = addDays(periodEnd(s.kind, p), 1)) {
    const end = periodEnd(s.kind, p)
    step(range(p, end).filter(d => done.has(d)).length >= s.times, end >= today || first > p)
  }
  return { current, best, unit: s.kind }
}

/** How many things were finished on each day. */
export function activity(checkins: Checkin[], tasks: Task[]): Map<string, number> {
  const m = new Map<string, number>()
  const add = (d: string) => m.set(d, (m.get(d) ?? 0) + 1)
  checkins.forEach(c => c.level && add(c.day))
  tasks.forEach(t => t.doneDay && add(t.doneDay))
  return m
}

/** Everything a habit has added up to: pages, sets, or simply times. */
export function total(h: Habit, own: Checkin[]): { n: number; unit: string } {
  if (h.measure) return { n: Math.round(own.reduce((s, c) => s + (c.amount ?? 0), 0) * 100) / 100, unit: h.measure.unit }
  const n = own.filter(c => c.level).length
  return { n, unit: n === 1 ? 'time' : 'times' }
}

/** Share of what was planned that got done over the last `days` days, 0 to 1. Null if nothing was planned yet. */
export function habitRate(h: Habit, own: Checkin[], today: string, days = 30): number | null {
  const earliest = addDays(today, 1 - days), first = firstDay(h, own)
  const window = range(first > earliest ? first : earliest, today), done = new Set(own.filter(c => c.level).map(c => c.day))
  const s = h.schedule
  if (s.kind === 'days') {
    const planned = window.filter(d => s.days.includes(weekday(d)) && (d !== today || done.has(d)))
    return planned.length ? planned.filter(d => done.has(d)).length / planned.length : null
  }
  const expected = Math.max(1, (s.times * window.length) / (s.kind === 'week' ? 7 : 30))
  return Math.min(1, window.filter(d => done.has(d)).length / expected)
}

/** Score per area from its habits' last 30 days, 0 to 100. Null where there is nothing to score. */
export function areaScores({ areas, habits, checkins }: Data, today: string): { area: Area; score: number | null }[] {
  return areas.map(area => {
    const rates = habits.filter(h => h.areaId === area.id)
      .map(h => habitRate(h, checkins.filter(c => c.habitId === h.id), today)).filter(r => r !== null)
    return { area, score: rates.length ? Math.round((100 * rates.reduce((a, b) => a + b, 0)) / rates.length) : null }
  })
}

// ---- Planning ----

/** Where an open task shows up now: unfinished ones move along to today, or to this week. */
export function placed(t: Task, today: string): { day: string | null; start: number | null; late: boolean } {
  if (t.doneDay || !t.day) return { day: t.day, start: t.start, late: false }
  const now = t.span === 'week' ? periodStart('week', today) : today
  return t.day < now ? { day: now, start: null, late: true } : { day: t.day, start: t.start, late: false }
}
export const tasksToday = (tasks: Task[], today: string) =>
  tasks.filter(t => !t.isProject && (t.doneDay ? t.doneDay === today : t.span === 'day' && placed(t, today).day === today))
    .sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay) || (placed(a, today).start ?? 1e4) - (placed(b, today).start ?? 1e4) || b.priority - a.priority || a.createdAt - b.createdAt)

/** What ticking or unticking changes. A finished task sits on the day it was finished. */
export function toggled(t: Task, today: string): Partial<Task> {
  if (t.doneDay) return { doneDay: null }
  if (t.isProject) return { doneDay: today }
  return { doneDay: today, day: today, span: 'day', start: t.day === today && t.span === 'day' ? t.start : null }
}

/** Three months of weeks, by their Monday, from the month of `day` on. A week belongs to the month its Thursday is in. */
export function quarterFrom(day: string): { month: string; weeks: string[] }[] {
  const d = toDate(addDays(periodStart('week', day), 3))
  return [0, 1, 2].map(i => {
    const first = dayKey(new Date(d.getFullYear(), d.getMonth() + i, 1)), last = periodEnd('month', first)
    return { month: first, weeks: range(first, last).filter(x => weekday(x) === 4).map(x => addDays(x, -3)) }
  })
}

/** Side-by-side columns for calendar entries that overlap. */
export function columns(items: { id: string; start: number; minutes: number }[]): Map<string, { col: number; cols: number }> {
  const out = new Map<string, { col: number; cols: number }>()
  let cluster: { id: string; col: number }[] = [], ends: number[] = []
  const close = () => { cluster.forEach(c => out.set(c.id, { col: c.col, cols: ends.length })); cluster = []; ends = [] }
  for (const t of [...items].sort((a, b) => a.start - b.start || b.minutes - a.minutes)) {
    if (ends.every(e => e <= t.start)) close()
    let col = ends.findIndex(e => e <= t.start)
    if (col < 0) col = ends.length
    ends[col] = t.start + t.minutes
    cluster.push({ id: t.id, col })
  }
  close()
  return out
}

/** Reads times the way people type them: 9, 9:30, 930, 14h30, 2pm. */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2})(?:\s*[:h.]?\s*(\d{2}))?\s*h?\s*(am|pm)?$/i.exec(text.trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0), half = m[3]?.toLowerCase()
  if (half && (h < 1 || h > 12)) return null
  if (half) h = (h % 12) + (half === 'pm' ? 12 : 0)
  return h < 24 && min < 60 ? h * 60 + min : null
}
export const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// ---- Goals ----

export interface GoalState { value: number; portion: number; status: 'reached' | 'late' | 'behind' | 'on track'; daysLeft: number; perWeek: number }
/** Compares progress with the share of time that has passed, with a little slack before "behind". */
export function goalState(g: Goal, logs: GoalLog[], today: string): GoalState {
  const own = logs.filter(l => l.goalId === g.id && l.day <= today)
  const value = own.length ? own.reduce((a, b) => (b.day > a.day ? b : a)).value : g.from
  const whole = g.target - g.from, share = whole ? Math.max(0, Math.min(1, (value - g.from) / whole)) : 1
  const days = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5)
  const daysLeft = days(today, g.due), passed = days(g.createdDay, today) / Math.max(1, days(g.createdDay, g.due))
  const status = share >= 1 ? 'reached' : daysLeft < 0 ? 'late' : share < passed - 0.1 ? 'behind' : 'on track'
  return { value, portion: share, status, daysLeft, perWeek: (g.target - value) / Math.max(1, daysLeft / 7) }
}

// ---- The day and the dashboard ----

export interface Part { value: number; done: number; total: number }
/** What counts today, and how far along it is. */
export function daySummary({ habits, checkins, tasks }: Data, today: string) {
  const entries = new Map(checkins.filter(c => c.day === today).map(c => [c.habitId, c]))
  const h: Part = { value: 0, done: 0, total: 0 }, t: Part = { value: 0, done: 0, total: 0 }
  const leveled = { total: 0, target: 0, bonus: 0 }
  for (const x of habits) {
    const e = entries.get(x.id)
    if (!e && !standing(x, checkins.filter(c => c.habitId === x.id), today).due) continue
    h.total++; h.value += portion(x, e); h.done += e?.level ? 1 : 0
    if (x.measure?.levels) { leveled.total++; leveled.target += (e?.level ?? 0) >= 2 ? 1 : 0; leveled.bonus += e?.level === 3 ? 1 : 0 }
  }
  for (const x of tasksToday(tasks, today)) { t.total++; if (x.doneDay) { t.done++; t.value++ } }
  const all: Part = { value: h.value + t.value, done: h.done + t.done, total: h.total + t.total }
  return { habits: h, tasks: t, all, leveled }
}

export interface Attention { kind: 'task' | 'project' | 'goal' | 'habit'; id: string; icon: string; title: string; why: string; urgent: boolean }
/** The few things worth knowing about, most pressing first. */
export function attention(data: Data, today: string): Attention[] {
  const { areas, habits, checkins, tasks, goals, goalLogs } = data
  const icon = (id: string | null) => areas.find(a => a.id === id)?.icon ?? ''
  const soon = addDays(today, 7), out: (Attention & { rank: number })[] = []
  for (const t of tasks) {
    if (t.doneDay) continue
    const add = (rank: number, why: string) => out.push({ kind: t.isProject ? 'project' : 'task', id: t.id, icon: icon(t.areaId), title: t.title, why, urgent: rank < 2, rank: rank - t.priority / 10 })
    const late = t.isProject ? !!t.day && t.day < today : placed(t, today).late
    if (late) add(0, `Late, was planned for ${nameDay(t.day!, today)}`)
    else if (t.isProject && t.day && t.day <= soon) add(1, `Due ${nameDay(t.day, today)}`)
    else if (t.priority === 3) add(2, t.day && t.span === 'day' ? `High priority, ${nameDay(t.day, today)}` : 'High priority, no day yet')
  }
  for (const g of goals) {
    const s = goalState(g, goalLogs, today)
    if (s.status === 'late' || s.status === 'behind') out.push({ kind: 'goal', id: g.id, icon: icon(g.areaId), title: g.name, why: s.status === 'late' ? 'Past its date' : 'Behind pace', urgent: s.status === 'late', rank: 1.5 })
  }
  for (const h of habits) {
    if (h.schedule.kind === 'days') continue
    const own = checkins.filter(c => c.habitId === h.id), s = standing(h, own, today)
    if (s.due && !own.some(c => c.day === today && c.level)) out.push({ kind: 'habit', id: h.id, icon: h.icon, title: h.name, why: `${s.times - s.count} to go, and every day left this ${h.schedule.kind} counts`, urgent: false, rank: 1.8 })
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ rank: _, ...a }) => a)
}
export function nameDay(day: string, today: string): string {
  if (day === today) return 'today'
  if (day === addDays(today, 1)) return 'tomorrow'
  if (day === addDays(today, -1)) return 'yesterday'
  const near = day > addDays(today, -7) && day < addDays(today, 7)
  return toDate(day).toLocaleDateString('en', near ? { weekday: 'long' } : { day: 'numeric', month: 'short', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
}

// ---- Merging and backups ----

/** Records in `incoming` that are new, or newer than what we hold. The latest edit wins. */
export function newer<T extends Synced>(current: T[], incoming: T[]): T[] {
  const have = new Map(current.map(r => [r.id, r.updatedAt]))
  return incoming.filter(r => r.updatedAt > (have.get(r.id) ?? -1))
}

type Raw = Record<string, unknown>
type RawData = Record<string, Raw[]>
/** Turns records from the first version of the app into the second, keeping their edit times. */
export function upgradeV1(old: RawData): RawData {
  const key = (h: Raw) => `${h.createdDay} ${h.id}`
  return {
    areas: DEFAULT_AREAS as unknown as Raw[],
    habits: [...old.habits].sort((a, b) => (key(a) < key(b) ? -1 : 1)).map(({ days, ...h }, order) =>
      ({ ...h, icon: '', areaId: null, order, schedule: { kind: 'days', days }, levels: null })),
    checkins: old.checkins.map(c => ({ ...c, level: 2, amount: null })),
    tasks: old.tasks.map(t => ({ ...t, areaId: null })),
  }
}
/** From the second version to the current one: amounts for any habit, planning, goals and a Learning area. */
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

const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null
const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => Number.isFinite(v)
const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dayKey(toDate(v)) === v
const orNull = (test: (v: unknown) => boolean) => (v: unknown) => v === null || test(v)
const base = (r: unknown): r is Raw => obj(r) && str(r.id) && num(r.updatedAt) && typeof r.deleted === 'boolean'
const schedule = (s: unknown) => obj(s) && (s.kind === 'days'
  ? Array.isArray(s.days) && s.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)
  : (s.kind === 'week' || s.kind === 'month') && Number.isInteger(s.times) && (s.times as number) > 0)
const measure = (m: unknown) => obj(m) && str(m.unit) && num(m.target) && (m.levels === null || (obj(m.levels) && num(m.levels.min) && num(m.levels.bonus)))
const id = orNull(str)
const VALID: Record<(typeof TABLES)[number], (r: Raw) => boolean> = {
  areas: a => str(a.name) && str(a.icon) && num(a.order),
  habits: h => str(h.name) && str(h.icon) && Number.isInteger(h.color) && id(h.areaId) && num(h.order) && schedule(h.schedule) && orNull(measure)(h.measure) && day(h.createdDay),
  checkins: c => str(c.habitId) && day(c.day) && [0, 1, 2, 3].includes(c.level as number) && orNull(num)(c.amount),
  tasks: t => str(t.title) && num(t.createdAt) && id(t.areaId) && [0, 1, 2, 3].includes(t.priority as number) && orNull(day)(t.day) && (t.span === 'day' || t.span === 'week') &&
    orNull(num)(t.start) && num(t.minutes) && orNull(day)(t.doneDay) && typeof t.isProject === 'boolean' && id(t.projectId) && id(t.goalId),
  goals: g => str(g.name) && id(g.areaId) && str(g.unit) && num(g.from) && num(g.target) && day(g.createdDay) && day(g.due) && str(g.dream),
  goalLogs: l => str(l.goalId) && day(l.day) && num(l.value),
}
export const VERSION = 3

/** Reads a backup file from any version. Throws if it isn't one, before anything is written. */
export function parseBackup(text: string): Data {
  const bad = new Error('This file is not a YAGMI backup. Nothing was changed.')
  let f: unknown
  try { f = JSON.parse(text) } catch { throw bad }
  if (!obj(f) || f.app !== 'yagmi' || !Number.isInteger(f.version) || (f.version as number) < 1) throw bad
  if ((f.version as number) > VERSION) throw new Error('This backup comes from a newer version of YAGMI. Reload the page to update, then try again.')
  const needed = f.version === 1 ? ['habits', 'checkins', 'tasks'] : f.version === 2 ? ['areas', 'habits', 'checkins', 'tasks'] : TABLES
  let d = f as RawData
  if (!needed.every(k => Array.isArray(d[k]) && d[k].every(base))) throw bad
  if (f.version === 1) d = upgradeV1(d)
  if ((f.version as number) < 3) d = upgradeV2(d)
  if (!TABLES.every(k => d[k].every(VALID[k]))) throw bad
  return Object.fromEntries(TABLES.map(k => [k, d[k]])) as unknown as Data
}
