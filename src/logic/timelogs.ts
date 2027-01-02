import { addDays, clock as hour } from './dates'
import { clockDay, spentBy, spentOf } from './clock'
import { ownOf, ruleOn, standing } from './habits'
import { ownerOf } from './notes'
import { firstUp, goalState, placed, resting, visionOf, withId } from './plan'
import { FIXED_ROUTINES, stepsOf } from './routines'
import type { Clock, Data, Goal, GoalLog, Habit, LogLink, NoteLink, Task, TimeLog } from './types'

// What time was spent on: logs, what they add to habits and goals, and sums for everything they touch.

const SECONDS = ['s', 'sec', 'secs', 'second', 'seconds'], MINUTES = ['m', 'min', 'mins', 'minute', 'minutes'], HOURS = ['h', 'hr', 'hrs', 'hour', 'hours']
/** How many seconds one of a unit is, if it is a unit of time. */
export function unitSeconds(unit: string): number | null {
  const u = unit.trim().toLowerCase().replace(/\.$/, '')
  return SECONDS.includes(u) ? 1 : MINUTES.includes(u) ? 60 : HOURS.includes(u) ? 3600 : null
}
const round = (n: number, to: number) => Math.round(n * to) / to
/** A time in a unit, as someone would write it: whole minutes, but quarters of an hour. Short ones keep their fractions. */
export const inUnit = (seconds: number, size: number) => { const n = seconds / size; return size === 1 || (size === 60 && n >= 1) ? Math.round(n) : round(n, 100) }

export const sameLink = (a: NoteLink, b: NoteLink) => a.table === b.table && a.id === b.id
/** The links that still lead somewhere. */
export const living = (data: Data, links: NoteLink[]) => links.filter(l => { const o = ownerOf(data, l); return o && !o.gone })

/** What a log does to one item. `tick` is for habits without an amount, `time` and `count` for a number to fill in, and `none` for anything else. */
export interface Effect { does: 'time' | 'count' | 'tick' | 'none'; unit: string; size: number; now: number; down: boolean }
/** A goal that one of the linked habits already counts towards gets nothing on top. */
export function effectOn(data: Data, l: NoteLink, day: string, links: NoteLink[] = []): Effect {
  const none: Effect = { does: 'none', unit: 'min', size: 60, now: 0, down: false }, measured = (unit: string, now: number, down = false): Effect => { const size = unitSeconds(unit); return { does: size ? 'time' : 'count', unit, size: size ?? 60, now, down } }
  if (l.table === 'habits') {
    const h = withId(data.habits, l.id)
    if (!h) return none
    const m = ruleOn(h, day).measure, entry = ownOf(data.checkins, h.id).get(day)
    return m ? measured(m.unit, entry?.amount ?? 0) : { ...none, does: 'tick', now: entry?.level ? 1 : 0 }
  }
  const g = l.table === 'goals' ? withId(data.goals, l.id) : undefined
  const fed = !!g && links.some(x => x.table === 'habits' && withId(data.habits, x.id)?.feeds.some(f => f.goalId === g.id && !f.to))
  return g && !g.doneDay && !fed ? measured(g.unit, goalState(data, g, day).value, g.target < g.from) : none
}
export const linkOf = (data: Data, l: NoteLink, seconds: number, amount: number | null = null): LogLink => { const o = ownerOf(data, l); return { table: l.table, id: l.id, seconds, amount, name: o?.name ?? '', icon: o?.icon ?? '' } }

/** The log a clock would leave, before anyone looked at it. Its amounts are only suggested. */
export function draftLog(data: Data, c: Clock, now: number, id: string): TimeLog {
  const day = clockDay(c), at = new Date(c.started), total = spentOf(c, now) / 1000, by = spentBy(c, now), links = new Map<string, LogLink>()
  const add = (l: NoteLink, seconds: number) => { const key = `${l.table}:${l.id}`, had = links.get(key); links.set(key, linkOf(data, l, Math.max(0, (had?.seconds ?? 0) + seconds))) }
  // What the whole session is linked to gets all of its time. A step gives its own time to its own links.
  for (const l of living(data, c.links)) add(l, total)
  for (const s of c.routine ? stepsOf(c.routine.items) : []) for (const l of living(data, s.links)) if ((by[s.id] ?? 0) > 0 && !c.links.some(x => sameLink(x, l))) add(l, by[s.id] / 1000)
  return {
    id, kind: c.kind, name: c.routine?.name ?? '', icon: c.routine?.icon ?? '', routineId: c.routine?.id ?? null, day, start: at.getHours() * 60 + at.getMinutes(), seconds: Math.round(total),
    rounds: c.routine && FIXED_ROUTINES.includes(c.routine.id) ? c.rounds : 0, laps: c.laps.map(l => Math.round(l)), links: [...links.values()].map((l, _, all) => ({ ...l, seconds: Math.round(l.seconds), amount: suggested(effectOn(data, l, day, all), l.seconds) })), createdAt: now, updatedAt: now, deleted: false,
  }
}
/** What to fill in to start with: the time where it is time that is counted, nothing where only its owner knows. */
export const suggested = (e: Effect, seconds: number): number | null => (e.does === 'time' ? inUnit(seconds, e.size) : e.does === 'tick' && !e.now ? 1 : null)
export const isPomodoro = (l: Pick<TimeLog, 'routineId'>) => !!l.routineId && FIXED_ROUTINES.includes(l.routineId)
/** Without a link, only a Pomodoro is worth keeping. */
export const canKeep = (l: TimeLog) => l.links.length > 0 || (isPomodoro(l) && l.rounds > 0)

// ---- What a log adds ----

export interface Added { link: NoteLink; day: string; by: number }
const addedBy = (l: TimeLog | null, sign: number): Added[] => (l?.links ?? []).flatMap(x => (x.amount && (x.table === 'habits' || x.table === 'goals') ? [{ link: { table: x.table, id: x.id }, day: l!.day, by: sign * x.amount }] : []))
/** What changes in habits and goals when one log takes the place of another. Either can be missing. Only what can still be changed. */
export function difference(data: Data, old: TimeLog | null, next: TimeLog | null): Added[] {
  const all = new Map<string, Added>()
  for (const a of [...addedBy(old, -1), ...addedBy(next, 1)]) { const k = `${a.link.table}:${a.link.id}:${a.day}`, had = all.get(k); all.set(k, had ? { ...had, by: round(had.by + a.by, 100) } : a) }
  return [...all.values()].filter(a => a.by && (a.link.table === 'habits' ? !!withId(data.habits, a.link.id) : withId(data.goals, a.link.id)?.doneDay === null))
}
/** Where a habit stands after something was added to its day. Without an amount it is done or not. */
export function habitAfter(data: Data, h: Habit, a: Added): number {
  const entry = ownOf(data.checkins, h.id).get(a.day), m = ruleOn(h, a.day).measure
  return m ? Math.max(0, round((entry?.amount ?? 0) + a.by, 100)) : a.by > 0 ? 1 : 0
}
/** The numbers of a goal after something was added to one of its days. Later days had it on top as well. */
export function goalAfter(data: Data, g: Goal, a: Added, today: string): Pick<GoalLog, 'day' | 'value' | 'fed'>[] {
  const day = a.day < g.createdDay ? g.createdDay : a.day, by = a.by * (g.target < g.from ? -1 : 1), later = data.goalLogs.filter(l => l.goalId === g.id && l.day >= day && l.day <= today), add = (v: number) => round(v + by, 100)
  const s = later.some(l => l.day === day) ? null : goalState(data, { ...g, doneValue: null }, day)
  return [...(s ? [{ day, value: add(s.value), fed: s.fed }] : []), ...later.map(l => ({ day: l.day, value: add(l.value), fed: l.fed }))]
}
/** What something added changes, for a message: from, to and the unit. */
export function changeOf(data: Data, a: Added, today: string): { name: string; icon: string; from: number; to: number; unit: string; tick: boolean } {
  const o = ownerOf(data, a.link)!
  if (a.link.table === 'habits') { const h = withId(data.habits, a.link.id)!, m = ruleOn(h, a.day).measure, e = ownOf(data.checkins, h.id).get(a.day); return { name: o.name, icon: o.icon, from: m ? (e?.amount ?? 0) : e?.level ? 1 : 0, to: habitAfter(data, h, a), unit: m?.unit ?? '', tick: !m } }
  const g = withId(data.goals, a.link.id)!, from = goalState(data, g, today).value
  return { name: o.name, icon: o.icon, from, to: round(from + a.by * (g.target < g.from ? -1 : 1), 100), unit: g.unit, tick: false }
}

// ---- Sums ----

/** Everything above an item, itself included: a step, its project, its goal and its vision. */
function above(data: Data, l: NoteLink): string[] {
  const own = `${l.table}:${l.id}`, x = l.table === 'habits' ? (withId(data.habits, l.id) ?? withId(data.pastHabits, l.id)) : l.table === 'tasks' ? withId(data.tasks, l.id) : l.table === 'goals' ? withId(data.goals, l.id) : undefined
  if (!x) return [own]
  const project = 'projectId' in x ? withId(data.tasks, x.projectId) : undefined, goal = 'goalId' in x ? (project ? project.goalId : x.goalId) : null, vision = visionOf(data, x)
  return [own, ...(project ? [`tasks:${project.id}`] : []), ...(goal ? [`goals:${goal}`] : []), ...(vision ? [`visions:${vision.id}`] : [])]
}
/** Seconds spent on an item for each day, with everything under it. One session never counts twice, even when it was for two things under the same goal. */
export function timeOn(data: Data, item: NoteLink): Map<string, number> {
  const key = `${item.table}:${item.id}`, out = new Map<string, number>()
  for (const l of data.timeLogs) {
    const most = Math.max(0, ...l.links.filter(x => above(data, x).includes(key)).map(x => x.seconds))
    if (most) out.set(l.day, (out.get(l.day) ?? 0) + most)
  }
  return out
}
/** Finished Pomodoro rounds for each day. */
export const roundsPerDay = (logs: TimeLog[]) => { const m = new Map<string, number>(); for (const l of logs) if (l.rounds) m.set(l.day, (m.get(l.day) ?? 0) + l.rounds); return m }

// ---- Choosing what to link ----

export interface Linkable extends NoteLink { name: string; icon: string; what: string }
/** Everything that is still open, or only what can be finished. */
export function linkables(data: Data, closable = false): Linkable[] {
  const of = (table: NoteLink['table'], id: string, name: string, icon: string, what: string): Linkable => ({ table, id, name: name || 'Untitled', icon, what })
  return [
    ...(closable ? [] : data.habits.map(h => of('habits', h.id, h.name, h.icon, 'Habit'))),
    ...data.tasks.filter(t => !t.doneDay && !(closable && t.persistent)).map(t => of('tasks', t.id, t.title, t.icon, t.persistent ? 'List' : t.isProject ? 'Project' : 'Task')),
    ...data.goals.filter(g => !g.doneDay).map(g => of('goals', g.id, g.name, g.icon || '🎯', 'Goal')), ...data.visions.filter(v => !v.doneDay).map(v => of('visions', v.id, v.name, v.icon, 'Vision')),
  ]
}
const TOP = 5
/** The ones used most in timers lately, then the most pressing ones, without repeating any. */
export function suggestions(data: Data, today: string, closable = false): { used: Linkable[]; pressing: Linkable[] } {
  const all = linkables(data, closable), find = (l: NoteLink) => all.find(x => sameLink(x, l)), often = new Map<string, number>(), since = addDays(today, -90)
  for (const l of data.timeLogs) if (l.day > since) for (const x of l.links) { const k = `${x.table}:${x.id}`; often.set(k, (often.get(k) ?? 0) + 1) }
  const used = closable ? [] : all.filter(x => often.has(`${x.table}:${x.id}`)).sort((a, b) => often.get(`${b.table}:${b.id}`)! - often.get(`${a.table}:${a.id}`)!).slice(0, TOP)
  const now = (t: Task) => { const p = placed(t, today); return !!t.day && p.day! <= today && p.day !== null }, tasks = data.tasks.filter(t => !t.doneDay && !t.isProject && !resting(data.tasks, t)), frog = tasks.filter(t => t.frog === today)
  const habits = closable ? [] : data.habits.filter(h => { const s = standing(h, ownOf(data.checkins, h.id), today); return s.shown && !s.level })
  const pressing = [...frog, ...firstUp(tasks.filter(now), today), ...tasks.filter(t => t.priority === 3 && !now(t))].map(t => ({ table: 'tasks' as const, id: t.id })), due = habits.map(h => ({ table: 'habits' as const, id: h.id }))
  // Habits and tasks take turns, so that neither hides the other.
  const mixed = Array.from({ length: Math.max(pressing.length, due.length) }, (_, i) => [pressing[i], due[i]]).flat().filter(x => !!x), rest = closable ? data.tasks.filter(t => t.isProject && !t.doneDay && !t.persistent).map(p => ({ table: 'tasks' as const, id: p.id })) : []
  return { used, pressing: [...new Map([...mixed, ...rest].map(l => [`${l.table}:${l.id}`, l])).values()].map(find).filter((x): x is Linkable => !!x && !used.some(u => sameLink(u, x))).slice(0, TOP) }
}
/** Every word has to be in the name. Names that start with what was typed come first. */
export function searchLinks(all: Linkable[], text: string): Linkable[] {
  const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), typed = fold(text).trim(), words = typed.split(/\s+/)
  return all.filter(x => { const n = fold(x.name); return words.every(w => n.includes(w)) }).sort((a, b) => Number(fold(b.name).startsWith(typed)) - Number(fold(a.name).startsWith(typed)) || a.name.length - b.name.length).slice(0, 30)
}
/** "Stopwatch", "Full Pomodoro" or "By hand", for lists. */
export const logName = (l: TimeLog) => l.name || { stopwatch: 'Stopwatch', timer: 'Timer', routine: 'Routine', hand: 'By hand' }[l.kind]
export const logWhen = (l: TimeLog) => (l.start === null ? '' : hour(l.start))
