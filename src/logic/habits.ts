import { addDays, daysBetween, monthEnd, monthOf, range, weekday, weekOf } from './dates'
import { anyHoliday, holidays, isHoliday } from './holiday'
import type { Checkin, Every, Habit, Level, Measure, Rule } from './types'

/** The checkins of one habit, by day. */
export type Own = Map<string, Checkin>
const byHabit = new WeakMap<Checkin[], Map<string, Own>>()
export function ownOf(checkins: Checkin[], habitId: string): Own {
  let all = byHabit.get(checkins)
  if (!all) {
    all = new Map()
    for (const c of checkins) {
      if (!all.has(c.habitId)) all.set(c.habitId, new Map())
      all.get(c.habitId)!.set(c.day, c)
    }
    byHabit.set(checkins, all)
  }
  return all.get(habitId) ?? new Map()
}

export function ruleOn(h: Habit, day: string): Rule {
  let rule = h.rules[0]
  for (const r of h.rules) if (r.from <= day) rule = r
  return rule
}
export const ruleNow = (h: Habit) => h.rules[h.rules.length - 1]
/** Adds changed rules from a day on. A second change on the same day replaces the first. */
export function withRule(h: Habit, next: Omit<Rule, 'from'>, today: string): Rule[] {
  const now = ruleNow(h), same = JSON.stringify([now.must, now.every, now.measure]) === JSON.stringify([next.must, next.every, next.measure])
  if (same) return h.rules
  if (h.createdDay >= today && h.rules.length === 1) return [{ ...next, from: now.from }]
  return [...h.rules.filter(r => r.from < today), { ...next, from: today }]
}

/**
 * Where a habit's week starts. Normally where the calendar's does. But chosen days that touch across that
 * edge, such as Sunday and Monday, belong together, so the week then starts at the first of them.
 */
export function anchorFor(days: number[], weekStart: number): number {
  const last = (weekStart + 6) % 7
  if (days.length === 7 || !days.includes(weekStart) || !days.includes(last)) return weekStart
  let a = last
  while (days.includes((a + 6) % 7)) a = (a + 6) % 7
  return a
}
export function periodOf(e: Every, day: string): { start: string; end: string } | null {
  if (e.kind === 'week') { const start = weekOf(day, e.anchor); return { start, end: addDays(start, 6) } }
  if (e.kind === 'month') return { start: monthOf(day), end: monthEnd(day) }
  return null
}
/** Is this one of the days the habit was given? Dates that a short month lacks move to its last day. */
export function isSlot(e: Every, day: string): boolean {
  if (e.kind === 'every') return true
  if (e.kind === 'month' && e.dates) {
    const d = Number(day.slice(8))
    return e.dates.includes(d) || (day === monthEnd(day) && e.dates.some(x => x > d))
  }
  return !e.days || e.days.includes(weekday(day))
}

export function levelFor(m: Measure, amount: number): Level {
  if (amount <= 0) return 0
  if (m.levels && amount >= m.levels.bonus) return 3
  if (amount >= m.target) return 2
  return m.levels && amount >= m.levels.min ? 1 : 0
}
const floorOf = (m: Measure) => m.levels?.min ?? m.target
const isTotal = (r: Rule) => r.measure?.per === 'total' && (r.every.kind === 'week' || r.every.kind === 'month')
export const addsUp = isTotal

function firstDay(h: Habit, own: Own): string {
  let first = h.createdDay
  for (const d of own.keys()) if (d < first) first = d
  return first
}
/** First day the rule applies to, reaching back to entries made before the habit was created. */
const beginOf = (h: Habit, r: Rule, first: string) => (r === h.rules[0] ? first : r.from)
/** How often it is needed in a period, less what was already over when the rule began. */
function needed(r: Rule, p: { start: string; end: string }, begin: string): number {
  if (r.every.kind !== 'week' && r.every.kind !== 'month') return 0
  // A week or a month with a holiday in it can be completed, but not missed.
  if (anyHoliday(p.start, p.end)) return 0
  if (isTotal(r)) return begin <= p.start ? 1 : 0
  const gone = begin > p.start ? range(p.start, addDays(begin, -1)).filter(d => isSlot(r.every, d)).length : 0
  return Math.max(0, r.every.times - gone)
}
/** Days of grace before an "every n days" habit counts as missed. */
const grace = (n: number) => Math.floor(n / 5)

export interface Standing {
  /** It should be on the list for that day. */
  shown: boolean
  /** The day isn't complete without it. */
  due: boolean
  level: Level
  /** 0 to 1. Anything from the commit level up is a full 1. */
  portion: number
  amount: number
  /** Progress of its week or month, this day included: times done, or the amount added up. */
  progress: { count: number; of: number; period: 'week' | 'month' } | null
}
/** Everything there is to know about a habit on one day. Later days are left out of it. */
export function standing(h: Habit, own: Own, day: string): Standing {
  const r = ruleOn(h, day), e = r.every, m = r.measure, entry = own.get(day), amount = entry?.amount ?? 0
  const first = firstDay(h, own), begin = beginOf(h, r, first)
  const started = day >= first && (!h.endDay || day < h.endDay)
  const level = entry?.level ?? 0
  const partial = m && amount > 0 ? Math.min(0.99, amount / floorOf(m)) : 0
  const base = { level, amount, portion: level ? 1 : partial, progress: null }
  const off = isHoliday(day)
  if (e.kind === 'day') { const on = started && isSlot(e, day); return { ...base, shown: on, due: on && !off } }
  if (e.kind === 'every') {
    const last = lastDone(own, addDays(day, -1), first), on = started && (!last || daysBetween(last, day) >= e.n)
    return { ...base, shown: on, due: on && !off }
  }
  const p = periodOf(e, day)!, before = day > p.start ? range(p.start, addDays(day, -1)) : []
  const slotsLeft = range(day, p.end).filter(d => isSlot(e, d)).length, need = needed(r, p, begin)
  if (isTotal(r)) {
    const past = before.reduce((s, d) => s + (own.get(d)?.amount ?? 0), 0), sum = Math.round((past + amount) * 100) / 100
    const reached = levelFor(m!, sum), was = levelFor(m!, past)
    return {
      level: amount > 0 ? reached : 0, amount, portion: Math.min(1, sum / floorOf(m!)),
      progress: { count: sum, of: m!.target, period: e.kind },
      shown: started && isSlot(e, day) && past < m!.target, due: started && isSlot(e, day) && need > 0 && slotsLeft === 1 && !was,
    }
  }
  const count = before.filter(d => own.get(d)?.level).length, left = need - count
  return {
    ...base, progress: { count: count + (level ? 1 : 0), of: e.times, period: e.kind },
    shown: started && isSlot(e, day) && count < e.times, due: started && isSlot(e, day) && left > 0 && left >= slotsLeft,
  }
}
function lastDone(own: Own, until: string, from: string): string | null {
  let last: string | null = null
  for (const [d, c] of own) if (c.level && d <= until && d >= from && (!last || d > last)) last = d
  return last
}

/** What one day meant for a habit: `gain` and `miss` are shares of a normal step of momentum. */
interface Step { day: string; must: boolean; counts: boolean; gain: number; miss: number; met: boolean; broke: boolean }
const GAIN = [0, 0.5, 1, 1.5]
const walks = new WeakMap<Own, { h: Habit; today: string; off: unknown; steps: Step[] }>()
/** Goes through a habit's life day by day. Momentum and streaks both need it, so the last walk is kept. */
export function walk(h: Habit, own: Own, today: string): readonly Step[] {
  const known = walks.get(own)
  if (known && known.h === h && known.today === today && known.off === holidays()) return known.steps
  const steps = walkAll(h, own, today)
  walks.set(own, { h, today, off: holidays(), steps })
  return steps
}
/** Today can only add, because it isn't over. Neither can a holiday take anything away. */
function walkAll(h: Habit, own: Own, today: string): Step[] {
  const first = firstDay(h, own), end = h.endDay && h.endDay <= today ? addDays(h.endDay, -1) : today, out: Step[] = []
  let rule: Rule | null = null, count = 0, sum = 0, last: string | null = null, met = false, missFrom = first
  for (let day = first; day <= end; day = addDays(day, 1)) {
    const r = ruleOn(h, day), e = r.every, m = r.measure, begin = beginOf(h, r, first), p = periodOf(e, day)
    if (r !== rule || (p && day === p.start)) {
      // A new rule in the middle of a week or month starts from what is already done in it.
      const from = p && p.start < day ? range(p.start > first ? p.start : first, addDays(day, -1)) : []
      count = from.filter(d => own.get(d)?.level).length
      sum = from.reduce((s, d) => s + (own.get(d)?.amount ?? 0), 0)
      met = isTotal(r) ? sum > 0 && !!levelFor(m!, sum) : e.kind !== 'day' && e.kind !== 'every' && count >= e.times
      if (r !== rule && e.kind === 'every') missFrom = begin
      rule = r
    }
    const entry = own.get(day), level = entry?.level ?? 0, off = isHoliday(day), over = day < today && !off
    const s: Step = { day, must: r.must, counts: !!entry, gain: 0, miss: 0, met: false, broke: false }
    if (isTotal(r)) {
      const was = sum
      sum += entry?.amount ?? 0
      s.gain = Math.max(0, Math.min(1, sum / m!.target) - Math.min(1, was / m!.target))
      if (m!.levels && was < m!.levels.bonus && sum >= m!.levels.bonus) s.gain += 0.5
      if (!met && sum > 0 && levelFor(m!, sum)) { met = true; s.met = true }
      if (day === p!.end && over && !met && needed(r, p!, begin)) { s.counts = true; s.miss = 1 - sum / floorOf(m!); s.broke = true }
    } else {
      s.gain = GAIN[level]
      if (e.kind === 'day') {
        if (level) s.met = true
        else if (isSlot(e, day) && !off) { s.counts = true; if (over) { if (!entry) s.miss = 1; s.broke = true } }
      } else if (e.kind === 'every') {
        if (level) { last = day; missFrom = addDays(day, e.n); s.met = true }
        else if (off) missFrom = addDays(missFrom, 1)
        else if (over && daysBetween(missFrom, day) === grace(e.n)) { s.counts = true; s.miss = 1; s.broke = true; missFrom = addDays(missFrom, e.n) }
        else if (!over && (!last || daysBetween(last, day) >= e.n)) s.counts = true
      } else {
        if (level) count++
        if (!met && count >= e.times) { met = true; s.met = true }
        const missing = needed(r, p!, begin) - count
        if (day === p!.end && over && missing > 0) { s.counts = true; s.miss = missing; s.broke = true }
      }
    }
    out.push(s)
  }
  return out
}

/** A miss costs this share of momentum. A day done gains it back towards 100. */
export const PULL = 0.1
export interface Point { day: string; value: number }
/**
 * Momentum per day, 0 to 100. Musts are averaged: done ones pull it up, missed ones cost a tenth of it.
 * Nice-tos only add, and only a little.
 */
export function momentum(habits: Habit[], checkins: Checkin[], today: string): Point[] {
  const days = new Map<string, { items: number; up: number; keep: number; nice: number }>()
  let first = ''
  for (const h of habits) {
    for (const s of walk(h, ownOf(checkins, h.id), today)) {
      if (!first || s.day < first) first = s.day
      let d = days.get(s.day)
      if (!d) days.set(s.day, (d = { items: 0, up: 0, keep: 0, nice: 0 }))
      if (!s.must) { d.nice += s.gain; continue }
      if (!s.counts) continue
      d.items++; d.up += s.gain; d.keep += 1 - (1 - PULL) ** s.miss
    }
  }
  if (!first) return []
  let value = 0
  return range(first, today).map(day => {
    const d = days.get(day)
    if (d?.items) value += (PULL * d.up * (100 - value) - d.keep * value) / d.items
    if (d?.nice) value += PULL * Math.min(0.5, 0.2 * d.nice) * (100 - value)
    return { day, value }
  })
}

export type Trend = 'up' | 'flat' | 'down'
/** Up as soon as today is ahead of yesterday. Before that, the direction of the last finished days. */
export function trendOf(points: Point[]): Trend {
  const v = points.map(p => p.value), n = v.length, falls = (i: number) => v[i] < v[i - 1] - 0.05
  if (n < 2) return n && v[0] > 0 ? 'up' : 'flat'
  if (v[n - 1] > v[n - 2] + 0.05) return 'up'
  if (n > 2 && v[n - 2] > v[n - 3] + 0.05) return 'up'
  return n > 4 && falls(n - 2) && falls(n - 3) && falls(n - 4) ? 'down' : 'flat'
}
export const FIRE = 90
/** Holidays are stepped over: they neither add to it nor end it. */
export function fireDays(points: Point[]): { current: number; best: number; total: number } {
  let run = 0, best = 0, total = 0
  for (const p of points) {
    if (isHoliday(p.day)) continue
    if (p.value >= FIRE) { total++; best = Math.max(best, ++run) } else run = 0
  }
  return { current: run, best, total }
}

export interface Streak { current: number; best: number; unit: 'day' | 'week' | 'month' | 'time' }
/** Days, weeks, months or times kept in a row. Any level counts, and days off are stepped over. */
export function streak(h: Habit, own: Own, today: string): Streak {
  let current = 0, best = 0
  for (const s of walk(h, own, today)) {
    if (s.met) best = Math.max(best, ++current)
    else if (s.broke) current = 0
  }
  const kind = ruleNow(h).every.kind
  return { current, best, unit: kind === 'every' ? 'time' : kind }
}

/** Everything it has added up to in its current unit: pages, sets, or simply times. */
export function total(h: Habit, own: Own): { n: number; unit: string } {
  const m = ruleNow(h).measure
  let n = 0
  for (const [day, c] of own) n += m ? (ruleOn(h, day).measure?.unit === m.unit ? (c.amount ?? 0) : 0) : c.level ? 1 : 0
  return { n: Math.round(n * 100) / 100, unit: m ? m.unit : n === 1 ? 'time' : 'times' }
}

/** Share of what was planned that got done over the last days, 0 to 1. Null if nothing was planned yet. */
export function habitRate(h: Habit, own: Own, today: string, days = 30): number | null {
  const first = firstDay(h, own), from = addDays(today, 1 - days)
  let want = 0, got = 0
  for (const day of range(first > from ? first : from, today)) {
    const r = ruleOn(h, day), e = r.every, entry = own.get(day), done = entry?.level ? 1 : 0
    if (!done && isHoliday(day)) continue
    if (e.kind === 'day') {
      if (!isSlot(e, day)) continue
      if (day < today || done) { want++; got += done }
    } else if (e.kind === 'every') { want += 1 / e.n; got += done }
    else {
      const length = e.kind === 'week' ? 7 : 30, whole = isTotal(r)
      want += (whole ? 1 : e.times) / length
      got += whole ? (entry?.amount ?? 0) / r.measure!.target : done
    }
  }
  if (!want || (want < 1 && !got)) return null
  return Math.min(1, got / Math.max(want, 0.01))
}

/** Did something happen here? For amounts that add up, any amount is worth a mark. */
export const active = (h: Habit | undefined, c: Checkin) => c.level > 0 || (!!h && isTotal(ruleOn(h, c.day)) && (c.amount ?? 0) > 0)
/** Adding up only makes sense over a week or a month. */
export const checkMeasure = (m: Measure, e: Every): Measure => (e.kind === 'week' || e.kind === 'month' ? m : { ...m, per: 'time' })
