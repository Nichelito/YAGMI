import { addDays, daysBetween, nameDay, weekOf } from './dates'
import { active, habitRate, ownOf, ruleOn, standing } from './habits'
import { GREY, type Area, type Data, type Feed, type Goal, type GoalLog, type Habit, type Look, type Task, type Vision } from './types'

// ---- Links: vision > goal > project > task, and vision or goal > habit ----

export const visionOf = (data: Data, x: { visionId: string | null; goalId?: string | null; projectId?: string | null }): Vision | null => {
  if (x.projectId) { const p = data.tasks.find(t => t.id === x.projectId); if (p) return visionOf(data, p) }
  if (x.goalId) { const g = data.goals.find(y => y.id === x.goalId); return g ? visionOf(data, g) : null }
  return data.visions.find(v => v.id === x.visionId) ?? null
}
export interface Seen extends Look { source: string | null }
type Linked = Look & { visionId: string | null; override: boolean; goalId?: string | null; projectId?: string | null }
/** What an item inherits, or null when it isn't linked to anything. */
export function inherited(data: Data, x: Linked): Seen | null {
  const project = x.projectId && data.tasks.find(t => t.id === x.projectId)
  if (project) return { ...lookOf(data, project), source: project.title }
  const goal = x.goalId && data.goals.find(g => g.id === x.goalId)
  if (goal) return { ...lookOf(data, goal), source: goal.name }
  const vision = x.visionId && data.visions.find(v => v.id === x.visionId)
  return vision ? { icon: vision.icon, color: vision.color, areaId: vision.areaId, source: vision.name } : null
}
/** How an item looks: from what it is linked to, or its own when that is unlocked. Without a link it is grey. */
export function lookOf(data: Data, x: Linked): Seen {
  const from = inherited(data, x)
  if (!from) return { icon: x.icon, color: 'target' in x ? x.color || GREY : GREY, areaId: x.areaId, source: null }
  // A goal or vision without an emoji or an area leaves the item its own.
  if (!x.override) return { ...from, icon: from.icon || x.icon, areaId: from.areaId ?? x.areaId }
  return { icon: x.icon || from.icon, color: x.color || from.color, areaId: x.areaId, source: from.source }
}

// ---- Tasks ----

/** Where an open task shows up now: unfinished ones move along to today, or to this week. */
export function placed(t: Task, today: string): { day: string | null; start: number | null; late: boolean } {
  if (t.doneDay || !t.day) return { day: t.day, start: t.start, late: false }
  if (t.span === 'week') { const week = weekOf(t.day), now = weekOf(today); return week < now ? { day: now, start: null, late: true } : { day: week, start: null, late: false } }
  return t.day < today ? { day: today, start: null, late: true } : { day: t.day, start: t.start, late: false }
}
/** Adds the days a late task was left open, before its plan changes. */
export function replan(t: Task, change: Partial<Task>, today: string): Partial<Task> {
  const leaves = 'day' in change || 'doneDay' in change
  if (!leaves || t.doneDay || t.isProject || t.span !== 'day' || !t.day || t.day >= today) return change
  return { ...change, missed: [...t.missed, { from: t.day, to: addDays(today, -1) }] }
}
/** What ticking or unticking changes. A finished task sits on the day it was finished. */
export function toggled(t: Task, today: string, inList = false): Partial<Task> {
  if (t.doneDay) return { doneDay: null }
  if (t.isProject || (inList && !t.day)) return { doneDay: today }
  return replan(t, { doneDay: today, day: today, span: 'day', start: t.day === today && t.span === 'day' ? t.start : null }, today)
}
const wasOpenOn = (t: Task, day: string, today: string) =>
  t.missed.some(m => m.from <= day && day <= m.to) || (!t.doneDay && t.span === 'day' && !!t.day && t.day <= day && day < today)
export type TaskSort = 'due' | 'priority'
/** Tasks of a day: open ones as planned, finished ones on the day they were finished. Late ones come first. */
export function tasksOn(tasks: Task[], day: string, today: string, sort: TaskSort = 'due'): Task[] {
  const late = (t: Task) => (day === today && placed(t, today).late ? 0 : 1), start = (t: Task) => placed(t, today).start ?? 1e4
  const byTime = (a: Task, b: Task) => start(a) - start(b), byWeight = (a: Task, b: Task) => b.priority - a.priority
  return tasks.filter(t => {
    if (t.isProject) return false
    if (t.doneDay === day) return t.day !== null
    if (day < today) return wasOpenOn(t, day, today)
    return !t.doneDay && t.span === 'day' && placed(t, today).day === day
  }).sort((a, b) => Number(a.doneDay === day) - Number(b.doneDay === day) || late(a) - late(b)
    || (sort === 'due' ? (a.day ?? '').localeCompare(b.day ?? '') || byTime(a, b) || byWeight(a, b) : byWeight(a, b) || byTime(a, b)) || a.createdAt - b.createdAt)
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

// ---- Goals ----

/** What habits have added to a goal so far. A habit without an amount adds 1 each time. */
export function fedBy(data: Data, goalId: string, today: string): number {
  let sum = 0
  for (const h of [...data.habits, ...data.pastHabits]) {
    const feeds = h.feeds.filter(f => f.goalId === goalId)
    if (!feeds.length) continue
    for (const c of ownOf(data.checkins, h.id).values()) {
      if (c.day <= today && feeds.some(f => f.from <= c.day && (!f.to || c.day <= f.to))) sum += ruleOn(h, c.day).measure ? (c.amount ?? 0) : c.level ? 1 : 0
    }
  }
  return Math.round(sum * 100) / 100
}
export const feedsNow = (h: Habit, goalId: string | null) => !!goalId && h.feeds.some(f => f.goalId === goalId && !f.to)
/** Starts or stops counting towards a goal. What was counted before stays counted. */
export function setFeed(feeds: Feed[], goalId: string | null, today: string): Feed[] {
  if (goalId && feeds.some(f => f.goalId === goalId && !f.to)) return feeds.map(f => (f.to || f.goalId === goalId ? f : { ...f, to: today }))
  const closed = feeds.map(f => (f.to ? f : { ...f, to: today }))
  if (!goalId) return closed
  const again = closed.findIndex(f => f.goalId === goalId && f.to === today)
  return again >= 0 ? closed.map((f, i) => (i === again ? { ...f, to: null } : f)) : [...closed, { goalId, from: today, to: null }]
}

export interface GoalState { value: number; portion: number; status: 'done' | 'reached' | 'late' | 'behind' | 'on track'; daysLeft: number; perWeek: number; fed: number }
/** Compares progress with the share of time that has passed, with a little slack before "behind". */
export function goalState(data: Data, g: Goal, today: string): GoalState {
  const own = data.goalLogs.filter((l: GoalLog) => l.goalId === g.id && l.day <= today), fed = fedBy(data, g.id, today)
  const log = own.length ? own.reduce((a, b) => (b.day > a.day ? b : a)) : { value: g.from, fed: 0 }
  const live = Math.round((log.value + (fed - log.fed) * (g.target < g.from ? -1 : 1)) * 100) / 100, value = g.doneValue ?? live
  const whole = g.target - g.from, portion = whole ? Math.max(0, Math.min(1, (value - g.from) / whole)) : 1
  const daysLeft = daysBetween(today, g.due), passed = daysBetween(g.createdDay, today) / Math.max(1, daysBetween(g.createdDay, g.due))
  const status = g.doneDay ? 'done' : portion >= 1 ? 'reached' : daysLeft < 0 ? 'late' : portion < passed - 0.1 ? 'behind' : 'on track'
  return { value, portion, status, daysLeft, perWeek: (g.target - value) / Math.max(1, daysLeft / 7), fed }
}

// ---- Days, areas and what needs attention ----

export interface Part { value: number; done: number; total: number }
/** How complete a day is. Musts and tasks make up the 100%. Nice-tos are extras. */
export function daySummary(data: Data, day: string, today: string) {
  const habits: Part = { value: 0, done: 0, total: 0 }, tasks: Part = { value: 0, done: 0, total: 0 }
  const leveled = { total: 0, target: 0, bonus: 0 }
  let extras = 0
  for (const h of day < today ? [...data.habits, ...data.pastHabits] : data.habits) {
    const s = standing(h, ownOf(data.checkins, h.id), day), r = ruleOn(h, day), done = s.level > 0
    if (!s.due && !done) continue
    if (r.measure?.levels) { leveled.total += r.must || done ? 1 : 0; leveled.target += s.level >= 2 ? 1 : 0; leveled.bonus += s.level === 3 ? 1 : 0 }
    if (!r.must) { extras += done ? 1 : 0; continue }
    habits.total++; habits.value += done ? 1 : s.portion; habits.done += done ? 1 : 0
  }
  for (const t of tasksOn(data.tasks, day, today)) { tasks.total++; if (t.doneDay === day) { tasks.done++; tasks.value++ } }
  const all: Part = { value: habits.value + tasks.value, done: habits.done + tasks.done, total: habits.total + tasks.total }
  return { habits, tasks, all, leveled, extras }
}

/** How many things were finished on each day. */
export function activity(data: Data): Map<string, number> {
  const m = new Map<string, number>(), by = new Map([...data.habits, ...data.pastHabits].map(h => [h.id, h]))
  const add = (d: string) => m.set(d, (m.get(d) ?? 0) + 1)
  data.checkins.forEach(c => active(by.get(c.habitId), c) && add(c.day))
  data.tasks.forEach(t => t.doneDay && add(t.doneDay))
  return m
}

/** Score per area from its habits' last 30 days, 0 to 100. Nice-tos can only add, up to 10 points. */
export function areaScores(data: Data, today: string): { area: Area; score: number | null }[] {
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
  return data.areas.map(area => {
    const musts: number[] = [], nice: number[] = []
    for (const h of data.habits) {
      if (lookOf(data, h).areaId !== area.id) continue
      const rate = habitRate(h, ownOf(data.checkins, h.id), today)
      if (rate !== null) (h.rules[h.rules.length - 1].must ? musts : nice).push(rate)
    }
    if (!musts.length && !nice.length) return { area, score: null }
    return { area, score: Math.round(musts.length ? Math.min(100, 100 * mean(musts) + (nice.length ? 10 * mean(nice) : 0)) : 50 * mean(nice)) }
  })
}

export interface Attention { kind: 'task' | 'project' | 'goal' | 'habit'; id: string; icon: string; title: string; why: string; urgent: boolean }
/** The few things worth knowing about, most pressing first. */
export function attention(data: Data, today: string): Attention[] {
  const soon = addDays(today, 7), out: (Attention & { rank: number })[] = []
  for (const t of data.tasks) {
    if (t.doneDay || t.persistent) continue
    const add = (rank: number, why: string) => out.push({ kind: t.isProject ? 'project' : 'task', id: t.id, icon: lookOf(data, t).icon, title: t.title, why, urgent: rank < 2, rank: rank - t.priority / 10 })
    const late = t.isProject ? !!t.day && t.day < today : placed(t, today).late
    if (late) add(0, `Overdue since ${nameDay(t.day!, today)}`)
    else if (t.isProject && t.day && t.day <= soon) add(1, `Due ${nameDay(t.day, today)}`)
    else if (t.priority === 3) add(2, t.day && t.span === 'day' ? `High priority, ${nameDay(t.day, today)}` : 'High priority, no day yet')
  }
  for (const g of data.goals) {
    const { status } = goalState(data, g, today)
    if (status === 'late' || status === 'behind' || status === 'reached')
      out.push({ kind: 'goal', id: g.id, icon: lookOf(data, g).icon, title: g.name, why: status === 'late' ? 'Past its date' : status === 'behind' ? 'Behind pace' : 'Reached: complete it or go further', urgent: status === 'late', rank: 1.5 })
  }
  for (const h of data.habits) {
    const r = ruleOn(h, today), s = standing(h, ownOf(data.checkins, h.id), today)
    if (r.must && r.every.kind !== 'day' && s.due && !s.level)
      out.push({ kind: 'habit', id: h.id, icon: lookOf(data, h).icon, title: h.name, why: r.every.kind === 'every' ? 'Its turn has come' : `Last chance to complete this ${r.every.kind}`, urgent: false, rank: 1.8 })
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ rank: _, ...a }) => a)
}
