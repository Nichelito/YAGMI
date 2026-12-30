// Pure rules: dates, momentum, activity, merging. No storage and no UI in here.

export interface Synced { id: string; updatedAt: number; deleted: boolean }
export interface Habit extends Synced {
  name: string
  color: number
  /** Weekdays it is planned for, 0 = Sunday. */
  days: number[]
  createdDay: string
  /** Reserved for the dreams milestone. */
  dreamId: string | null
}
export interface Checkin extends Synced { habitId: string; day: string }
export interface Task extends Synced {
  title: string
  createdAt: number
  /** Day it is planned for; null means "later". */
  day: string | null
  doneDay: string | null
  projectId: string | null
}
export interface Data { habits: Habit[]; checkins: Checkin[]; tasks: Task[] }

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

export const isPlanned = (h: Habit, day: string) => h.days.includes(weekday(day))
export const checkinId = (habitId: string, day: string) => `${habitId}:${day}`

/** Each day moves momentum this share of the way towards 100 (done) or 0 (missed). */
export const PULL = 0.1

function startDay(habits: Habit[], checkins: Checkin[]): string | null {
  const days = [...habits.map(h => h.createdDay), ...checkins.map(c => c.day)]
  return days.length ? days.reduce((a, b) => (a < b ? a : b)) : null
}

/**
 * Momentum per day, 0 to 100. A missed day costs a tenth of what you have, never all of it.
 * Days with nothing planned don't count, and today only counts once something is done.
 */
export function momentum(habits: Habit[], checkins: Checkin[], today: string): { day: string; value: number }[] {
  const start = startDay(habits, checkins)
  if (!start) return []
  const done = new Set(checkins.map(c => checkinId(c.habitId, c.day)))
  const first = new Map(habits.map(h => [h.id, startDay([h], checkins.filter(c => c.habitId === h.id))!]))
  let value = 0
  return range(start, today).map(day => {
    let planned = 0, hit = 0
    for (const h of habits) {
      if (first.get(h.id)! > day) continue
      const did = done.has(checkinId(h.id, day))
      if (did) hit++
      if (did || isPlanned(h, day)) planned++
    }
    if (planned) {
      const next = value + PULL * (100 * hit / planned - value)
      value = day === today ? Math.max(value, next) : next
    }
    return { day, value }
  })
}

/** How many things were finished on each day. */
export function activity(checkins: Checkin[], tasks: Task[]): Map<string, number> {
  const m = new Map<string, number>()
  const add = (d: string) => m.set(d, (m.get(d) ?? 0) + 1)
  checkins.forEach(c => add(c.day))
  tasks.forEach(t => t.doneDay && add(t.doneDay))
  return m
}

/** Records in `incoming` that are new, or newer than what we hold. The latest edit wins. */
export function newer<T extends Synced>(current: T[], incoming: T[]): T[] {
  const have = new Map(current.map(r => [r.id, r.updatedAt]))
  return incoming.filter(r => r.updatedAt > (have.get(r.id) ?? -1))
}

const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dayKey(toDate(v)) === v
const dayOrNull = (v: unknown) => v === null || day(v)
const strOrNull = (v: unknown) => v === null || typeof v === 'string'
const base = (r: unknown): r is Record<string, unknown> =>
  obj(r) && typeof r.id === 'string' && Number.isFinite(r.updatedAt) && typeof r.deleted === 'boolean'

/** Reads a backup file. Throws if it isn't one, before anything is written. */
export function parseBackup(text: string): Data {
  const bad = new Error('This file is not a YAGMI backup. Nothing was changed.')
  let f: unknown
  try { f = JSON.parse(text) } catch { throw bad }
  if (!obj(f) || f.app !== 'yagmi' || f.version !== 1) throw bad
  const { habits, checkins, tasks } = f
  if (!Array.isArray(habits) || !Array.isArray(checkins) || !Array.isArray(tasks)) throw bad
  const ok =
    habits.every(h => base(h) && typeof h.name === 'string' && Number.isInteger(h.color) && day(h.createdDay) &&
      strOrNull(h.dreamId) && Array.isArray(h.days) && h.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) &&
    checkins.every(c => base(c) && typeof c.habitId === 'string' && day(c.day)) &&
    tasks.every(t => base(t) && typeof t.title === 'string' && Number.isFinite(t.createdAt) &&
      dayOrNull(t.day) && dayOrNull(t.doneDay) && strOrNull(t.projectId))
  if (!ok) throw bad
  return { habits, checkins, tasks } as Data
}
