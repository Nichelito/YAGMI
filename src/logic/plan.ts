import { addDays, daysBetween, nameDay, weekOf } from './dates'
import { active, habitRate, ownOf, ruleOn, standing } from './habits'
import { holidayDays, isHoliday } from './holiday'
import { GREY, type Area, type Data, type Feed, type Goal, type GoalLog, type Habit, type Look, type NoteLink, type Pending, type Task, type Vision } from './types'

const byId = new WeakMap<readonly { id: string }[], Map<string, unknown>>()
/** Finds something in a list by its id, however long the list is. */
export function withId<T extends { id: string }>(list: readonly T[], id: string | null | undefined): T | undefined {
  if (!id) return undefined
  let ids = byId.get(list)
  if (!ids) byId.set(list, (ids = new Map(list.map(x => [x.id, x]))))
  return ids.get(id) as T | undefined
}

// ---- Links: vision > goal > project > task, and vision or goal > habit ----

export const visionOf = (data: Data, x: { visionId: string | null; goalId?: string | null; projectId?: string | null }): Vision | null => {
  if (x.projectId) { const p = withId(data.tasks, x.projectId); if (p) return visionOf(data, p) }
  if (x.goalId) { const g = withId(data.goals, x.goalId); return g ? visionOf(data, g) : null }
  return withId(data.visions, x.visionId) ?? null
}
export const goalOf = (data: Data, x: { goalId?: string | null; projectId?: string | null }): Goal | null => {
  const id = x.projectId ? withId(data.tasks, x.projectId)?.goalId : x.goalId
  return withId(data.goals, id) ?? null
}
/** The emoji shown where a goal is mentioned. */
export const goalIcon = (g: Goal) => g.icon || '🎯'

export interface Seen extends Look { source: string | null; sourceIcon: string }
type Linked = Look & { visionId: string | null; override: boolean; goalId?: string | null; projectId?: string | null }
/** What an item is directly linked to, with its colour and area. Null when it stands alone. */
export function inherited(data: Data, x: Linked): Seen | null {
  const project = withId(data.tasks, x.projectId)
  if (project) return { ...lookOf(data, project), source: project.title, sourceIcon: project.icon }
  const goal = withId(data.goals, x.goalId)
  if (goal) return { ...lookOf(data, goal), source: goal.name, sourceIcon: goalIcon(goal) }
  const vision = withId(data.visions, x.visionId)
  return vision ? { icon: vision.icon, color: vision.color, areaId: vision.areaId, source: vision.name, sourceIcon: vision.icon } : null
}
/** How an item looks: always its own emoji, with the colour and area of what it is linked to, or its own when unlocked. */
export function lookOf(data: Data, x: Linked): Seen {
  const from = inherited(data, x)
  if (!from) return { icon: x.icon, color: x.color || GREY, areaId: x.areaId, source: null, sourceIcon: '' }
  const own = x.override
  // A goal or vision without an area leaves the item its own.
  return { icon: x.icon, color: (own && x.color) || from.color, areaId: own ? x.areaId : (from.areaId ?? x.areaId), source: from.source, sourceIcon: from.sourceIcon }
}

// ---- Pending ----

/** Is it waiting, by itself or with its project? */
export const resting = (tasks: readonly Task[], t: Task): boolean => !t.doneDay && (!!t.pending || (!!t.projectId && !!openProject(tasks, t)?.pending))
const openProject = (tasks: readonly Task[], t: Task) => { const p = withId(tasks, t.projectId); return p && !p.doneDay ? p : undefined }
/** Was it waiting on a day? Those days never count against it. Something finished while it waited had waited until then. */
export const waitedOn = (t: Task, day: string): boolean => t.waited.some(w => w.from <= day && day <= w.to) || (!!t.pending && t.pending.since <= day && (!t.doneDay || day < t.doneDay))
/** The day to think of something that waits again, once it has come. */
const reminded = (t: Task, day: string) => !t.doneDay && !!t.pending?.remind && t.pending.remind <= day
/** What changes when it stops waiting. `was` when it happens by itself. */
export const released = (t: Task, today: string, itself = false): Partial<Task> => (!t.pending ? {} : { pending: null, waited: itself || t.pending.since < today ? [...t.waited, { from: t.pending.since, to: addDays(today, -1), was: itself ? t.pending : null }] : t.waited })
/** What changes when it starts to wait, or waits for something else. A frog can't wait. */
export const waits = (t: Task, p: Omit<Pending, 'since'>, today: string): Partial<Task> => ({ pending: { ...p, since: t.pending?.since ?? today }, ...(!t.doneDay && t.frog && { frog: null }) })

export interface Blocker { icon: string; name: string; open: boolean }
/** What something waits for, if it is another item. Null when that is gone. */
export function blockerOf(data: Data, l: NoteLink): Blocker | null {
  if (l.table === 'tasks') { const t = withId(data.tasks, l.id); return t ? { icon: t.icon, name: t.title || 'Untitled', open: !t.doneDay } : null }
  if (l.table === 'goals') { const g = withId(data.goals, l.id); return g ? { icon: goalIcon(g), name: g.name, open: !g.doneDay } : null }
  if (l.table === 'visions') { const v = withId(data.visions, l.id); return v ? { icon: v.icon, name: v.name, open: !v.doneDay } : null }
  return null
}
/** "the delivery" or "🎨 Paint the wall" */
export const waitingFor = (data: Data, p: Pending): string => { const b = p.link && blockerOf(data, p.link); return b ? `${b.icon} ${b.name}`.trim() : p.text }
/** Would this make two things wait for each other? */
export function circular(tasks: readonly Task[], id: string, on: NoteLink): boolean {
  const seen = new Set<string>()
  for (let l: NoteLink | null = on; l && l.table === 'tasks' && !seen.has(l.id); ) { if (l.id === id) return true; seen.add(l.id); const t: Task | undefined = withId(tasks, l.id); if (t?.projectId === id) return true; l = t?.pending?.link ?? null }
  return false
}
/** Tasks that no longer have to wait, because what they waited for is finished or gone, and those that have to after all. */
export function waitingChanges(data: Data, today: string): { task: Task; change: Partial<Task>; free: boolean }[] {
  return data.tasks.flatMap((t): { task: Task; change: Partial<Task>; free: boolean }[] => {
    if (t.doneDay) return []
    if (t.pending?.link) return blockerOf(data, t.pending.link)?.open ? [] : [{ task: t, change: released(t, today, true), free: true }]
    // Reopened on the same day: ticking it was a mistake.
    const last = t.waited.at(-1)
    return !t.pending && last?.was?.link && last.to === addDays(today, -1) && blockerOf(data, last.was.link)?.open ? [{ task: t, change: { pending: last.was, waited: t.waited.slice(0, -1) }, free: false }] : []
  })
}

// ---- Tasks ----

/** Where an open task shows up now: unfinished ones move along to today, or to this week. */
export function placed(t: Task, today: string): { day: string | null; start: number | null; late: boolean } {
  if (t.doneDay || !t.day) return { day: t.day, start: t.start, late: false }
  if (t.span === 'week') { const week = weekOf(t.day), now = weekOf(today); return week < now ? { day: now, start: null, late: true } : { day: week, start: null, late: false } }
  return t.day < today ? { day: today, start: null, late: true } : { day: t.day, start: t.start, late: false }
}
/** What to do first: the soonest due, then the most important, then in the order it was added. */
export function firstUp(tasks: readonly Task[], today: string): Task[] {
  const when = new Map(tasks.map(t => { const p = placed(t, today); return [t.id, t.day ? `${p.late ? t.day : p.day} ${String(p.start ?? 9999).padStart(4, '0')}` : '~'] }))
  return [...tasks].sort((a, b) => (when.get(a.id)! < when.get(b.id)! ? -1 : when.get(a.id)! > when.get(b.id)! ? 1 : 0) || b.priority - a.priority || a.createdAt - b.createdAt)
}
/** Adds the days a late task was left open, before its plan changes. */
export function replan(t: Task, change: Partial<Task>, today: string): Partial<Task> {
  const leaves = 'day' in change || 'doneDay' in change
  // A frog stays with its day: planning the task for another one hands the frog back.
  if ('day' in change && !('doneDay' in change) && t.frog && (change.day !== placed(t, today).day || change.span === 'week')) change = { ...change, frog: null }
  if (!leaves || t.doneDay || t.isProject || t.span !== 'day' || !t.day || t.day >= today) return change
  return { ...change, missed: [...t.missed, { from: t.day, to: addDays(today, -1) }] }
}
/** What ticking or unticking changes. A finished task sits on the day it was finished. */
export function toggled(t: Task, today: string, inList = false, frog = false): Partial<Task> {
  if (t.doneDay) return { doneDay: null }
  if (t.isProject || (inList && !t.day)) return { doneDay: today }
  return replan(t, { doneDay: today, day: today, span: 'day', start: t.day === today && t.span === 'day' ? t.start : null, frog: frog ? today : null }, today)
}
const wasOpenOn = (tasks: readonly Task[], t: Task, day: string, today: string) => !waitedOn(t, day) && !(t.projectId && waitedOn(withId(tasks, t.projectId) ?? t, day)) && (
  t.missed.some(m => m.from <= day && day <= m.to) || (!t.doneDay && t.span === 'day' && !!t.day && t.day <= day && day < today))

/** The one thing of a day, while it is open. An unfinished frog moves along to today, unless a later one was chosen. */
export function frogOf(tasks: Task[], day: string, today: string): Task | null {
  if (day < today) return null
  const open = (t: Task) => !t.doneDay && !t.isProject && t.span === 'day' && placed(t, today).day === day && !resting(tasks, t)
  const chosen = day > today ? day : tasks.reduce((m, t) => (t.frog && t.frog <= today && t.frog > m ? t.frog : m), '')
  return (chosen && tasks.find(t => t.frog === chosen && open(t))) || null
}
/** Was this the one thing of that day, and is it done? */
export const frogDone = (t: Task, day: string) => t.frog === day && t.doneDay === day
/** Is this task the one thing of the day it is on? */
export const isFrog = (tasks: Task[], t: Task, today: string) => {
  if (t.doneDay) return t.frog === t.doneDay
  const { day } = placed(t, today)
  return !!t.frog && !!day && frogOf(tasks, day, today)?.id === t.id
}
/** What changes when a day gets another frog, or none. Only open tasks give theirs up: finished frogs stay finished. */
export const chooseFrog = (tasks: Task[], day: string, id: string | null, today: string): { id: string; frog: string | null }[] => [
  ...tasks.filter(t => t.id !== id && !t.doneDay && t.frog && (day === today ? t.frog <= today : t.frog === day)).map(t => ({ id: t.id, frog: null })),
  ...(id ? [{ id, frog: day }] : []),
]

export type TaskSort = 'due' | 'priority'
/**
 * Tasks of a day: open ones as planned, finished ones on the day they were finished. The frog comes first, then late
 * ones. Due means date, time, then priority. Priority means priority, date, then time.
 */
export function tasksOn(tasks: Task[], day: string, today: string, sort: TaskSort = 'due'): Task[] {
  const frog = frogOf(tasks, day, today)?.id
  const late = (t: Task) => (t.id === frog ? 0 : day === today && placed(t, today).late ? 1 : 2), start = (t: Task) => placed(t, today).start ?? 1e4
  const byDate = (a: Task, b: Task) => (a.day ?? '').localeCompare(b.day ?? '') || start(a) - start(b), byWeight = (a: Task, b: Task) => b.priority - a.priority
  return tasks.filter(t => {
    if (t.isProject) return false
    if (t.doneDay === day) return t.day !== null
    if (day < today) return wasOpenOn(tasks, t, day, today)
    return !t.doneDay && (t.span === 'day' && placed(t, today).day === day || (day === today ? reminded(t, today) : t.pending?.remind === day))
  }).sort((a, b) => Number(a.doneDay === day) - Number(b.doneDay === day) || late(a) - late(b)
    || (sort === 'due' ? byDate(a, b) || byWeight(a, b) : byWeight(a, b) || byDate(a, b)) || a.createdAt - b.createdAt)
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
  const daysLeft = daysBetween(today, g.due), free = holidayDays(g.createdDay, today), passed = (daysBetween(g.createdDay, today) - free) / Math.max(1, daysBetween(g.createdDay, g.due) - free)
  const status = g.doneDay ? 'done' : portion >= 1 ? 'reached' : daysLeft < 0 ? 'late' : portion < passed - 0.1 ? 'behind' : 'on track'
  return { value, portion, status, daysLeft, perWeek: (g.target - value) / Math.max(1, daysLeft / 7), fed }
}

/** Takes a goal to its next stage. What was reached is kept, with its date. */
export const nextStage = (g: Goal, value: number, today: string): Pick<Goal, 'stages' | 'from' | 'createdDay'> =>
  ({ stages: [...g.stages, { from: g.from, start: g.createdDay, target: g.target, due: g.due, value, day: today }], from: value, createdDay: today })
/** Where a goal stood on every day its number changed, from its first start on. */
export function goalSeries(data: Data, g: Goal, today: string): { day: string; value: number }[] {
  const first = g.stages[0], start = first?.start ?? g.createdDay, end = g.doneDay ?? today, sign = g.target < g.from ? -1 : 1
  const logs = new Map(data.goalLogs.filter(l => l.goalId === g.id).map(l => [l.day, l])), out = [{ day: start, value: first?.from ?? g.from }]
  let base = out[0].value, at = 0, sum = 0
  const added = new Map<string, number>()
  for (const h of [...data.habits, ...data.pastHabits]) {
    const feeds = h.feeds.filter(f => f.goalId === g.id)
    if (feeds.length) for (const c of ownOf(data.checkins, h.id).values())
      if (feeds.some(f => f.from <= c.day && (!f.to || c.day <= f.to))) added.set(c.day, (added.get(c.day) ?? 0) + (ruleOn(h, c.day).measure ? (c.amount ?? 0) : c.level ? 1 : 0))
  }
  for (const day of [...new Set([...logs.keys(), ...added.keys()])].filter(d => d >= start && d <= end).sort()) {
    sum += added.get(day) ?? 0
    const log = logs.get(day)
    if (log) { base = log.value; at = log.fed }
    out.push({ day, value: Math.round((base + (sum - at) * sign) * 100) / 100 })
  }
  if (g.doneValue !== null) out.push({ day: end, value: g.doneValue })
  else if (out.at(-1)!.day < end) out.push({ day: end, value: out.at(-1)!.value })
  return out
}

/** What changes for something that loses its link: it keeps the colour and the area it had. */
export function unlinked(data: Data, x: Goal | Habit | Task, today: string): Partial<Goal & Habit & Task> {
  const { color, areaId } = lookOf(data, x)
  return { visionId: null, override: false, color, areaId, ...('goalId' in x && { goalId: null }), ...('feeds' in x && { feeds: setFeed(x.feeds, null, today) }) }
}
/** What changes for something that is linked elsewhere. A habit goes on counting if it counted before and the units match. */
export function relinked(data: Data, x: Goal | Habit | Task, to: { visionId: string | null; goalId: string | null }, today: string): Partial<Goal & Habit & Task> {
  if (!('goalId' in x)) return { visionId: to.visionId }
  if (!('feeds' in x)) return to
  const goal = data.goals.find(g => g.id === to.goalId), m = x.rules[x.rules.length - 1].measure
  return { ...to, feeds: setFeed(x.feeds, feedsNow(x, x.goalId) && goal && (!m || m.unit === goal.unit) ? goal.id : null, today) }
}

/** Open things directly linked to a goal or a vision. */
export function openUnder(data: Data, of: { goalId: string } | { visionId: string }): { goals: Goal[]; habits: Habit[]; tasks: Task[] } {
  const here = (x: { goalId?: string | null; visionId: string | null }) => ('goalId' in of ? x.goalId === of.goalId : x.visionId === of.visionId && !x.goalId)
  return { goals: 'visionId' in of ? data.goals.filter(g => g.visionId === of.visionId && !g.doneDay) : [], habits: data.habits.filter(here), tasks: data.tasks.filter(t => !t.doneDay && !t.projectId && here(t)) }
}

// ---- Days, areas and what needs attention ----

export interface Share { value: number; done: number; total: number }
/** How complete a day is. Musts and tasks make up the 100%. Nice-tos are extras, and what is pending doesn't count until it is done. */
export function daySummary(data: Data, day: string, today: string) {
  const habits: Share = { value: 0, done: 0, total: 0 }, tasks: Share = { value: 0, done: 0, total: 0 }
  const leveled = { total: 0, target: 0, bonus: 0 }
  let extras = 0
  for (const h of day < today ? [...data.habits, ...data.pastHabits] : data.habits) {
    const s = standing(h, ownOf(data.checkins, h.id), day), r = ruleOn(h, day), done = s.level > 0
    if (!s.due && !done) continue
    if (r.measure?.levels) { leveled.total += r.must || done ? 1 : 0; leveled.target += s.level >= 2 ? 1 : 0; leveled.bonus += s.level === 3 ? 1 : 0 }
    if (!r.must) { extras += done ? 1 : 0; continue }
    habits.total++; habits.value += done ? 1 : s.portion; habits.done += done ? 1 : 0
  }
  for (const t of tasksOn(data.tasks, day, today)) { if (resting(data.tasks, t)) continue; tasks.total++; if (t.doneDay === day) { tasks.done++; tasks.value++ } }
  const all: Share = { value: habits.value + tasks.value, done: habits.done + tasks.done, total: habits.total + tasks.total }
  return { habits, tasks, all, leveled, extras }
}

/** Days off have no share: what wasn't done on them isn't missing. */
export const hasShare = (day: string) => !isHoliday(day)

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
    const forWhat = t.pending && waitingFor(data, t.pending), rest = t.pending ? `, pending${forWhat ? `: ${forWhat}` : ''}` : ''
    const add = (rank: number, text: string) => { const why = text + rest; out.push({ kind: t.isProject ? 'project' : 'task', id: t.id, icon: t.icon, title: t.title, why, urgent: rank < 2, rank: rank - t.priority / 10 }) }
    const late = t.isProject ? !!t.day && t.day < today : placed(t, today).late
    if (late) add(0, `Overdue since ${nameDay(t.day!, today)}`)
    else if (t.isProject && t.day && t.day <= soon) add(1, `Due ${nameDay(t.day, today)}`)
    else if (t.priority === 3) add(2, t.day && t.span === 'day' ? `High priority, ${nameDay(t.day, today)}` : 'High priority, no day yet')
    else if (reminded(t, today)) add(1.6, 'Reminder')
  }
  for (const g of data.goals) {
    const { status } = goalState(data, g, today)
    if (status === 'late' || status === 'behind' || status === 'reached')
      out.push({ kind: 'goal', id: g.id, icon: goalIcon(g), title: g.name, why: status === 'late' ? 'Past its date' : status === 'behind' ? 'Behind pace' : 'Reached: complete it or go further', urgent: status === 'late', rank: 1.5 })
  }
  for (const h of data.habits) {
    const r = ruleOn(h, today), s = standing(h, ownOf(data.checkins, h.id), today)
    if (r.must && r.every.kind !== 'day' && s.due && !s.level)
      out.push({ kind: 'habit', id: h.id, icon: h.icon, title: h.name, why: r.every.kind === 'every' ? 'Its turn has come' : `Last chance to complete this ${r.every.kind}`, urgent: false, rank: 1.8 })
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ rank: _, ...a }) => a)
}
