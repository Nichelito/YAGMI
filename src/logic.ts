// Pure rules: dates, schedules, momentum, streaks, activity, merging. No storage and no UI in here.

export interface Synced { id: string; updatedAt: number; deleted: boolean }
export interface Area extends Synced { name: string; icon: string; order: number }
/** Certain weekdays (0 = Sunday), or a number of days in each week or month, whichever they are. */
export type Schedule = { kind: 'days'; days: number[] } | { kind: 'week' | 'month'; times: number }
export interface Levels { unit: string; amounts: [number, number, number] }
/** 1 = minimum, 2 = target, 3 = bonus. Habits without levels always use 2. */
export type Level = 1 | 2 | 3
export interface Habit extends Synced {
  name: string
  icon: string
  color: number
  areaId: string | null
  order: number
  schedule: Schedule
  levels: Levels | null
  createdDay: string
  /** Reserved for the dreams milestone. */
  dreamId: string | null
}
export interface Checkin extends Synced {
  habitId: string
  day: string
  level: Level
  /** What the level meant at the time, so that editing a habit doesn't rewrite its past. */
  amount: number | null
}
export interface Task extends Synced {
  title: string
  createdAt: number
  areaId: string | null
  /** Day it is planned for; null means "later". */
  day: string | null
  doneDay: string | null
  projectId: string | null
}
export interface Data { areas: Area[]; habits: Habit[]; checkins: Checkin[]; tasks: Task[] }

// Fixed ids and the oldest possible edit time: two devices agree on them, and any edit wins.
export const DEFAULT_AREAS: Area[] = [['health', 'Health', '💪'], ['relationship', 'Relationship', '❤️'], ['work', 'Work', '💼'], ['fun', 'Fun', '🎈']]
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

export const checkinId = (habitId: string, day: string) => `${habitId}:${day}`
const firstDay = (h: Habit, own: Checkin[]) => own.reduce((a, c) => (c.day < a ? c.day : a), h.createdDay)

/** Where a habit stands on a day: is it expected, and how far along is its week or month? */
export function standing(h: Habit, own: Checkin[], day: string): { due: boolean; count: number; times: number } {
  const s = h.schedule
  if (s.kind === 'days') return { due: s.days.includes(weekday(day)), count: 0, times: 0 }
  const start = periodStart(s.kind, day), end = periodEnd(s.kind, day)
  const inside = own.filter(c => c.day >= start && c.day <= end)
  const left = s.times - inside.filter(c => c.day !== day).length
  // Only expected once every remaining day is needed, and never in the period it was created in.
  const due = left > 0 && left >= range(day, end).length && firstDay(h, own) <= start
  return { due, count: inside.length, times: s.times }
}

/** Each miss costs this share of momentum. Each day done gains it back towards 100. */
export const PULL = 0.1
const GAIN: Record<Level, number> = { 1: 0.5, 2: 1, 3: 1.5 }

/**
 * Momentum per day, 0 to 100. A miss costs a tenth of what you have, never all of it. Even the
 * minimum raises it. Days with nothing expected don't count, and today can only raise it.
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
        if (!level && h.s.days.includes(weekday(day))) {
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
  const s = h.schedule, first = firstDay(h, own), done = new Set(own.map(c => c.day))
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
  checkins.forEach(c => add(c.day))
  tasks.forEach(t => t.doneDay && add(t.doneDay))
  return m
}

/** How many things were finished in each area since a day. Things without an area are under null. */
export function areaCounts({ habits, checkins, tasks }: Data, since: string): Map<string | null, number> {
  const m = new Map<string | null, number>(), area = new Map(habits.map(h => [h.id, h.areaId]))
  const add = (a: string | null) => m.set(a, (m.get(a) ?? 0) + 1)
  checkins.forEach(c => c.day >= since && add(area.get(c.habitId) ?? null))
  tasks.forEach(t => t.doneDay && t.doneDay >= since && add(t.areaId))
  return m
}

/** Records in `incoming` that are new, or newer than what we hold. The latest edit wins. */
export function newer<T extends Synced>(current: T[], incoming: T[]): T[] {
  const have = new Map(current.map(r => [r.id, r.updatedAt]))
  return incoming.filter(r => r.updatedAt > (have.get(r.id) ?? -1))
}

type Raw = Record<string, unknown>
/** Turns records from the first version of the app into the current shape, keeping their edit times. */
export function upgradeV1(old: { habits: Raw[]; checkins: Raw[]; tasks: Raw[] }): Raw & { habits: Raw[]; checkins: Raw[]; tasks: Raw[] } {
  const key = (h: Raw) => `${h.createdDay} ${h.id}`
  return {
    areas: DEFAULT_AREAS,
    habits: [...old.habits].sort((a, b) => (key(a) < key(b) ? -1 : 1)).map(({ days, ...h }, order) =>
      ({ ...h, icon: '', areaId: null, order, schedule: { kind: 'days', days }, levels: null })),
    checkins: old.checkins.map(c => ({ ...c, level: 2, amount: null })),
    tasks: old.tasks.map(t => ({ ...t, areaId: null })),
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
const levels = (l: unknown) => obj(l) && str(l.unit) && Array.isArray(l.amounts) && l.amounts.length === 3 && l.amounts.every(num)

/** Reads a backup file from any version. Throws if it isn't one, before anything is written. */
export function parseBackup(text: string): Data {
  const bad = new Error('This file is not a YAGMI backup. Nothing was changed.')
  let f: unknown
  try { f = JSON.parse(text) } catch { throw bad }
  if (!obj(f) || f.app !== 'yagmi') throw bad
  if (typeof f.version === 'number' && f.version > 2) throw new Error('This backup comes from a newer version of YAGMI. Reload the page to update, then try again.')
  const lists = [f.habits, f.checkins, f.tasks]
  if (!lists.every(l => Array.isArray(l) && l.every(base))) throw bad
  if (f.version === 1) f = upgradeV1(f as Parameters<typeof upgradeV1>[0])
  else if (f.version !== 2) throw bad
  const { areas, habits, checkins, tasks } = f as Record<string, Raw[]>
  const ok = Array.isArray(areas) &&
    areas.every(a => base(a) && str(a.name) && str(a.icon) && num(a.order)) &&
    habits.every(h => str(h.name) && str(h.icon) && Number.isInteger(h.color) && orNull(str)(h.areaId) && num(h.order) &&
      schedule(h.schedule) && orNull(levels)(h.levels) && day(h.createdDay) && orNull(str)(h.dreamId)) &&
    checkins.every(c => str(c.habitId) && day(c.day) && [1, 2, 3].includes(c.level as number) && orNull(num)(c.amount)) &&
    tasks.every(t => str(t.title) && num(t.createdAt) && orNull(str)(t.areaId) && orNull(day)(t.day) && orNull(day)(t.doneDay) && orNull(str)(t.projectId))
  if (!ok) throw bad
  return { areas, habits, checkins, tasks } as unknown as Data
}
