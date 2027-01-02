import { afterEach, describe, expect, it } from 'vitest'
import {
  attention, blockerOf, canKeep, chooseFrog, circular, clockDay, copyRoutine, countTurns, daySummary, DEFAULT_AREAS, difference, draftLog, effectOn, fireDays, frogOf, FULL_POMODORO, goalAfter, goalState, habitAfter, habitRate, holidayDays, inUnit, isHoliday,
  isPomodoro, lap, lengthOf, longer, matches, momentum, newRoutine, newStopwatch, newTimer, ownOf, padParts, padSeconds, pause, POMODORO, range, readable, released, resting, resume, roundsPerDay, routineProblem, routinesFrom, searchLinks, setHolidays, shortTime, shown, skip, spentOf, spokenTime, standing, streak, suggested,
  suggestions, switchHoliday, tasksOn, timeOn, timeText, toggled, turnOf, turnsOf, unitSeconds, upTo, waitingChanges, waits, linkables, grouped,
  type Checkin, type Clock, type Data, type Every, type Goal, type Habit, type Holiday, type Measure, type Routine, type Task, type TimeLog, type Vision,
} from '.'

const stamp = { updatedAt: 1, deleted: false }, ALL = [0, 1, 2, 3, 4, 5, 6], look = { icon: '', color: '', areaId: null }, link = { visionId: null, goalId: null, override: false }
const daily: Every = { kind: 'day', days: ALL }
const habit = (id: string, every: Every = daily, measure: Measure | null = null, over: Partial<Habit> = {}): Habit => ({ id, name: id, ...look, ...link, order: 0, moment: 'any', createdDay: '2026-03-01', endDay: null, rules: [{ from: '2026-03-01', must: true, every, measure }], feeds: [], ...stamp, ...over })
const tick = (habitId: string, day: string, amount: number | null = null): Checkin => ({ id: `${habitId}:${day}`, habitId, day, level: 2, amount, ...stamp })
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, createdAt: 1, ...look, ...link, priority: 0, day: null, span: 'day', start: null, minutes: 60, doneDay: null, isProject: false, persistent: false, projectId: null, frog: null, missed: [], pending: null, waited: [], ...stamp, ...over })
const goal = (id: string, over: Partial<Goal> = {}): Goal => ({ id, name: id, visionId: null, override: false, ...look, unit: 'pages', from: 0, target: 1000, createdDay: '2026-03-01', due: '2026-06-09', doneDay: null, doneValue: null, stages: [], ...stamp, ...over })
const vision = (id: string): Vision => ({ id, name: id, text: '', image: null, ...look, order: 0, createdDay: '2026-03-01', doneDay: null, ...stamp })
const data = (over: Partial<Data> = {}): Data => ({ areas: DEFAULT_AREAS, visions: [], habits: [], pastHabits: [], checkins: [], tasks: [], goals: [], goalLogs: [], profile: null, notes: [], templates: [], entries: [], entryTrash: [], holidays: [], clock: null, routines: [], groups: [], timeLogs: [], ...over })
const off = (from: string, to: string | null = null, id = from): Holiday => ({ id, from, to, ...stamp })
const wait = (over = {}) => ({ since: '2026-03-10', text: '', link: null, remind: null, ...over })
const min: Measure = { unit: 'min', target: 30, levels: null, per: 'time' }
// 2026-03-02 is a Monday.
const D = (n: number) => `2026-03-${String(n).padStart(2, '0')}`
afterEach(() => setHolidays([]))

describe('holiday mode', () => {
  const done = range(D(1), D(10)).map(d => tick('h', d)), h = habit('h')
  it('freezes momentum and streaks, and goes on from there', () => {
    const before = momentum([h], done, D(11)).at(-1)!.value
    setHolidays([off(D(11), D(20))])
    const own = ownOf([...done], 'h'), points = momentum([h], [...done], D(20))
    expect(points.at(-1)!.value).toBeCloseTo(before)
    expect(streak(h, own, D(20))).toMatchObject({ current: 10, best: 10 })
    expect(standing(h, own, D(15))).toMatchObject({ shown: true, due: false })
    // The first normal day counts again.
    expect(streak(h, ownOf([...done], 'h'), D(22)).current).toBe(0)
    expect(momentum([h], [...done], D(22)).at(-1)!.value).toBeLessThan(before)
  })
  it('counts what is done anyway', () => {
    setHolidays([off(D(11))])
    const more = [...done, tick('h', D(12))]
    expect(streak(h, ownOf(more, 'h'), D(14)).current).toBe(11)
    expect(momentum([h], more, D(14)).at(-1)!.value).toBeGreaterThan(momentum([h], more, D(11)).at(-1)!.value)
  })
  it('never lets a week or a month with a holiday in it be missed', () => {
    const w = habit('w', { kind: 'week', days: ALL, times: 3, anchor: 1 }), m = habit('m', { kind: 'month', days: ALL, dates: null, times: 2 }), total = habit('t', { kind: 'week', days: ALL, times: 1, anchor: 1 }, { ...min, per: 'total' })
    const broken = (x: Habit, today: string) => streak(x, ownOf([tick(x.id, D(2)), tick(x.id, D(3)), tick(x.id, D(4))], x.id), today).current
    expect(broken(w, D(20))).toBe(0)
    setHolidays([off(D(11), D(12))])
    expect(broken(w, D(16))).toBe(1)
    expect(standing(w, ownOf([], 'w'), D(15)).due).toBe(false)
    expect(standing(m, ownOf([], 'm'), D(31)).due).toBe(false)
    expect(standing(total, ownOf([], 't'), D(15)).due).toBe(false)
    // The week after is an ordinary one.
    expect(standing(w, ownOf([], 'w'), D(20)).due).toBe(true)
    expect(broken(w, D(23))).toBe(0)
  })
  it('lets every few days wait', () => {
    const e = habit('e', { kind: 'every', n: 3 }), c = [tick('e', D(2))], missedBy = (today: string) => streak(e, ownOf([...c], 'e'), today).current === 0
    expect([missedBy(D(5)), missedBy(D(6))]).toEqual([false, true])
    setHolidays([off(D(3), D(10))])
    expect([missedBy(D(11)), missedBy(D(13)), missedBy(D(14))]).toEqual([false, false, true])
  })
  it('steps over days on fire, rates and the pace of goals', () => {
    const points = range(D(1), D(6)).map(day => ({ day, value: 95 }))
    setHolidays([off(D(3), D(5))])
    expect(fireDays(points)).toEqual({ current: 3, best: 3, total: 3 })
    expect(habitRate(h, ownOf([tick('h', D(1)), tick('h', D(2))], 'h'), D(6))).toBe(1)
    const g = goal('g', { due: D(31) }), at = (today: string) => goalState(data({ goals: [g], goalLogs: [{ id: 'l', goalId: 'g', day: D(1), value: 300, fed: 0, ...stamp }] }), g, today).status
    setHolidays([])
    expect(at(D(20))).toBe('behind')
    setHolidays([off(D(5), D(20))])
    expect(at(D(20))).toBe('on track')
  })
  it('is a switch: both days are free, and twice on one day never happened', () => {
    const press = (list: Holiday[], today: string) => { const { id, change } = switchHoliday(list, today, `new ${today}`), old = list.find(x => x.id === id); return [...list.filter(x => x.id !== id), { ...off(today), ...old, ...change, id }].filter(x => !x.deleted) }
    const on = press([], D(3)), over = press(on, D(7))
    expect([on[0].from, on[0].to, over[0].to]).toEqual([D(3), null, D(7)])
    expect(press(on, D(3))).toEqual([])
    expect(press(over, D(7))).toMatchObject([{ from: D(3), to: null }])
    expect(press(over, D(9))).toHaveLength(2)
    setHolidays(over)
    expect([D(2), D(3), D(7), D(8)].map(isHoliday)).toEqual([false, true, true, false])
    expect(holidayDays(D(1), D(31))).toBe(5)
  })
})

describe('pending', () => {
  const T = D(12)
  it('rests without counting, and counts once it is done', () => {
    const a = task('a', { day: T }), b = task('b', { day: T, pending: wait() }), sum = (...tasks: Task[]) => daySummary(data({ tasks }), T, T).tasks
    expect(sum(a, b)).toMatchObject({ done: 0, total: 1 })
    expect(tasksOn([a, b], T, T).map(t => t.id)).toEqual(['a', 'b'])
    expect(sum(a, { ...b, ...toggled(b, T) })).toMatchObject({ done: 1, total: 2 })
    // Unticked, it waits again.
    expect(resting([], { ...b, ...toggled(b, T), ...toggled({ ...b, doneDay: T }, T) })).toBe(true)
  })
  it('shows up on its day, overdue, and from its reminder on', () => {
    const on = (t: Task, day: string, today: string) => tasksOn([t], day, today).length === 1
    expect(on(task('a', { day: D(10), pending: wait() }), T, T)).toBe(true)
    const r = task('b', { pending: wait({ remind: D(14) }) })
    expect([on(r, T, T), on(r, D(14), T), on(r, D(14), D(14)), on(r, D(16), D(16)), on(r, D(17), D(16))]).toEqual([false, true, true, true, false])
  })
  it('never makes a past day worse', () => {
    const t = task('a', { day: D(8), pending: wait({ since: D(10) }) })
    expect(range(D(8), D(11)).map(d => tasksOn([t], d, T).length)).toEqual([1, 1, 0, 0])
    const free = { ...t, ...released(t, T) }
    expect([free.pending, ...range(D(8), D(13)).map(d => tasksOn([free], d, D(14)).length)]).toEqual([null, 1, 1, 0, 0, 1, 1])
    const finished = { ...t, ...toggled(t, T) }
    expect(range(D(8), D(12)).map(d => tasksOn([finished], d, D(14)).length)).toEqual([1, 1, 0, 0, 1])
  })
  it('takes the steps of a project along', () => {
    const p = task('p', { isProject: true, pending: wait() }), s = task('s', { projectId: 'p', day: T })
    expect([resting([p, s], s), daySummary(data({ tasks: [p, s] }), T, T).tasks.total, tasksOn([p, s], D(11), T).length]).toEqual([true, 0, 0])
  })
  it('can’t be the frog', () => {
    const t = task('a', { day: T, frog: T })
    expect(frogOf([t], T, T)?.id).toBe('a')
    expect({ ...t, ...waits(t, { text: 'x', link: null, remind: null }, T) }).toMatchObject({ frog: null, pending: { since: T, text: 'x' } })
    expect(frogOf([{ ...t, pending: wait() }], T, T)).toBeNull()
    expect(chooseFrog([t], T, null, T)).toEqual([{ id: 'a', frog: null }])
  })
  it('opens when what it waited for is finished or gone, and waits again if that was a mistake', () => {
    const on = { table: 'tasks' as const, id: 'b' }, a = task('a', { day: D(10), pending: wait({ link: on }) }), b = task('b')
    expect(waitingChanges(data({ tasks: [a, b] }), T)).toEqual([])
    const [c] = waitingChanges(data({ tasks: [a, { ...b, doneDay: T }] }), T), free = { ...a, ...c.change }
    expect([c.free, free.pending, free.waited[0].to]).toEqual([true, null, D(11)])
    // Its day has passed, so it is overdue.
    expect(attention(data({ tasks: [free, { ...b, doneDay: T }] }), T)[0].why).toContain('Overdue')
    const [back] = waitingChanges(data({ tasks: [free, b] }), T)
    expect([back.free, { ...free, ...back.change }.pending?.link, { ...free, ...back.change }.waited]).toEqual([false, on, []])
    expect(waitingChanges(data({ tasks: [free, b] }), D(13))).toEqual([])
    expect(waitingChanges(data({ tasks: [a] }), T)).toHaveLength(1)
    expect(blockerOf(data({ goals: [goal('g')] }), { table: 'goals', id: 'g' })).toMatchObject({ open: true, name: 'g' })
  })
  it('doesn’t let two things wait for each other', () => {
    const t = (id: string, on: string | null) => task(id, { pending: on ? wait({ link: { table: 'tasks', id: on } }) : null })
    expect(circular([t('a', null), t('b', 'a')], 'a', { table: 'tasks', id: 'b' })).toBe(true)
    expect(circular([t('a', null), t('b', 'c'), t('c', null)], 'a', { table: 'tasks', id: 'b' })).toBe(false)
  })
  it('stays on the radar and in the filters', () => {
    const d = data({ tasks: [task('a', { priority: 3, pending: wait({ text: 'the delivery' }) }), task('b', { pending: wait({ remind: T }) }), task('c')] })
    expect(attention(d, T).map(a => a.why)).toEqual(['Reminder, pending', 'High priority, no day yet, pending: the delivery'].sort((x, y) => (x.startsWith('Reminder') ? -1 : 1) - (y.startsWith('Reminder') ? -1 : 1)))
    const q = { where: [[{ field: 'status', not: false, values: ['pending'] }]], sort: [], group: null }
    expect(d.tasks.filter(t => matches('tasks', t, q, d, T)).map(t => t.id)).toEqual(['a', 'b'])
  })
})

const S = 1000, M = 60 * S, t0 = new Date(2026, 2, 12, 10, 0).getTime()
const routines = routinesFrom([]), by = (id: string) => routines.find(r => r.id === id)!
describe('the clock', () => {
  it('counts a stopwatch through pauses and laps', () => {
    let c = newStopwatch(t0, [])
    c = lap(c, t0 + 10 * S); c = pause(c, t0 + 15 * S)
    expect([shown(c, t0 + M).ms, c.laps, c.since]).toEqual([15 * S, [10 * S], null])
    c = resume(c, t0 + M)
    expect([spentOf(c, t0 + M + 5 * S), upTo(c, t0 + 100 * M) === c]).toEqual([20 * S, true])
  })
  it('ends a timer at the right moment, however late it is looked at', () => {
    const c = newTimer(t0, 600, []), late = upTo(c, t0 + 60 * M)
    expect([shown(c, t0 + M), late.ended, late.since, spentOf(late, t0 + 90 * M)]).toEqual([{ ms: 9 * M, down: true, share: 0.1 }, t0 + 10 * M, null, 10 * M])
    const paused = resume(pause(c, t0 + 4 * M), t0 + 20 * M)
    expect(upTo(paused, t0 + 30 * M).ended).toBe(t0 + 26 * M)
    expect(upTo(longer(c, t0 + M), t0 + 30 * M).ended).toBe(t0 + 11 * M)
    const again = longer(late, t0 + 60 * M)
    expect([shown(again, t0 + 60 * M).ms, upTo(again, t0 + 61 * M).ended]).toEqual([M, t0 + 61 * M])
  })
  it('goes through a full Pomodoro, and waits after every break', () => {
    let c = newRoutine(t0, by(FULL_POMODORO), []), now = t0
    expect([turnsOf(c.routine!.items).length, lengthOf(c.routine!.items).seconds]).toEqual([8, 130 * 60])
    for (let i = 1; i <= 3; i++) {
      c = upTo(c, now + 29 * M)
      expect([c.at, c.rounds, turnOf(c)!.of]).toEqual([i * 2 - 1, i, `${i} of 3`])
      c = upTo(c, now + 500 * M)
      expect([c.waits, c.since, spentOf(c, now + 600 * M)]).toEqual([true, null, i * 30 * M])
      now += 1000 * M
      c = resume(c, now)
    }
    c = upTo(c, now + 40 * M)
    expect([c.rounds, c.ended, spentOf(c, now)]).toEqual([4, now + 40 * M, 130 * M])
  })
  it('doesn’t count what is skipped, and no round either', () => {
    let c = newRoutine(t0, by(POMODORO), [])
    c = skip(c, t0 + 10 * M)
    expect([c.at, c.rounds, spentOf(c, t0 + 10 * M)]).toEqual([1, 0, 10 * M])
    c = skip(c, t0 + 12 * M)
    expect([c.ended, spentOf(c, t0 + 99 * M)]).toEqual([t0 + 12 * M, 12 * M])
  })
  it('lays out Tabata and box breathing as agreed', () => {
    const tabata = turnsOf(by('tabata').items), box = turnsOf(by('box-breathing').items)
    expect([lengthOf(by('tabata').items).seconds, tabata.length, countTurns(by('tabata').items), tabata[1].of, tabata.at(-1)!.of, tabata.filter(t => t.step.seconds === 60).length]).toEqual([1450, 1 + 80 + 4, 85, '1 of 5, 1 of 8', '5 of 5, 8 of 8', 4])
    expect([lengthOf(by('box-breathing').items).seconds, new Set(box.map(t => t.step.icon)).size, new Set(box.map(t => t.step.color)).size, new Set(box.map(t => t.step.sound)).size]).toEqual([138, 4, 4, 3])
  })
  it('waits at a step without a time', () => {
    const r: Routine = { ...by('tabata'), id: 'r', items: [{ id: 'a', kind: 'step', name: 'Shower', icon: '', color: '', seconds: null, wait: false, sound: '', links: [], focus: false }, { id: 'b', kind: 'step', name: 'Read', icon: '', color: '', seconds: 60, wait: false, sound: '', links: [], focus: false }] }
    let c = upTo(newRoutine(t0, r, []), t0 + 50 * M)
    expect([c.at, shown(c, t0 + 50 * M)]).toEqual([0, { ms: 50 * M, down: false, share: 0 }])
    c = upTo(skip(c, t0 + 50 * M), t0 + 52 * M)
    expect([c.ended, c.spent]).toEqual([t0 + 51 * M, { a: 50 * M, b: M }])
  })
  it('keeps the two Pomodoros as they are, and copies are ordinary', () => {
    const changed = routinesFrom([{ ...by(POMODORO), name: 'x', icon: '🥫', items: [], hidden: true }, { ...by('tabata'), deleted: true }]), p = changed.find(r => r.id === POMODORO)!
    expect([p.name, p.icon, p.hidden, lengthOf(p.items).seconds, changed.some(r => r.id === 'tabata')]).toEqual(['Pomodoro round', '🥫', true, 1800, false])
    expect(upTo(newRoutine(t0, copyRoutine(by(POMODORO), 'c', 1, 9), []), t0 + 60 * M).rounds).toBe(0)
  })
  it('says what is wrong with a routine', () => {
    const step = { ...turnsOf(by(POMODORO).items)[0].step }
    expect(routineProblem({ name: '', items: [step] })).toContain('title')
    expect(routineProblem({ name: 'x', items: [] })).toContain('step')
    expect(routineProblem({ name: 'x', items: [step, { id: 'r', kind: 'repeat', times: 2, rest: 0, items: [] }] })).toContain('empty')
    expect(routineProblem({ name: 'x', items: [{ id: 'r', kind: 'repeat', times: 99, rest: 0, items: [{ id: 'q', kind: 'repeat', times: 99, rest: 0, items: [step] }] }] })).toContain('2000')
    for (const r of routines) expect(routineProblem(r)).toBe('')
  })
  it('writes and reads time', () => {
    expect([timeText(0), timeText(12_400), timeText(65_000), timeText(3_912_000), timeText(59_001, true), shortTime(3_912_000), spokenTime(45), spokenTime(90), spokenTime(1500), spokenTime(3900), spokenTime(7200)]).toEqual(['0s', '12s', '1m05s', '1h05m12s', '1m00s', '1:05:12', '45 s', '1 min 30 s', '25 min', '1 h 05 min', '2 h'])
    expect([padSeconds('10000'), padSeconds('8000'), padSeconds('5'), padParts('130'), padSeconds('')]).toEqual([3600, 4800, 5, ['00', '01', '30'], 0])
  })
})

describe('logs', () => {
  const T = D(12), h = habit('walk', daily, min, { goalId: 'fit' }), plain = habit('plain'), book = goal('book'), fit = goal('fit', { unit: 'hours', visionId: 'v' }), hl = { table: 'habits' as const, id: 'walk' }, gl = { table: 'goals' as const, id: 'book' }
  const d = data({ habits: [h, plain], goals: [book, fit], visions: [vision('v')], checkins: [tick('walk', T, 20)], goalLogs: [{ id: 'book:x', goalId: 'book', day: D(5), value: 240, fed: 0, ...stamp }], routines })
  const draft = (c: Clock, now: number, x = d) => draftLog(x, c, now, 'l')
  const log = (over: Partial<TimeLog>): TimeLog => ({ id: 'l', kind: 'hand', name: '', icon: '', routineId: null, day: T, start: null, seconds: 3900, rounds: 0, laps: [], links: [], createdAt: 1, ...stamp, ...over })
  const on = (table: 'habits' | 'goals' | 'tasks' | 'visions', id: string, seconds: number, amount: number | null = null) => ({ table, id, seconds, amount, name: id, icon: '' })
  it('knows units of time, however they are written', () => {
    expect(['sec', 'Seconds', 'min', 'minutes', 'hr', 'Hrs', 'hour', 'h', 'pages', ''].map(unitSeconds)).toEqual([1, 1, 60, 60, 3600, 3600, 3600, 3600, null, null])
    expect([inUnit(3900, 60), inUnit(3900, 3600), inUnit(20, 60), inUnit(3930, 60)]).toEqual([65, 1.08, 0.33, 66])
  })
  it('fills in time as an addition, and asks for everything else', () => {
    const l = draft(newStopwatch(t0, [hl, gl, { table: 'habits', id: 'plain' }]), t0 + 65 * M)
    expect(l.links.map(x => [x.id, x.seconds, x.amount])).toEqual([['walk', 3900, 65], ['book', 3900, null], ['plain', 3900, 1]])
    expect(effectOn(d, hl, T)).toMatchObject({ does: 'time', now: 20 })
    const adds = difference(d, null, { ...l, links: l.links.map(x => (x.id === 'book' ? { ...x, amount: 25 } : x)) })
    expect([habitAfter(d, h, adds[0]), goalAfter(d, book, adds[1], T), habitAfter(d, plain, adds[2])]).toEqual([85, [{ day: T, value: 265, fed: 0 }], 1])
  })
  it('takes off exactly what it added', () => {
    const l = log({ links: [on('habits', 'walk', 3900, 65)] }), after = { ...d, checkins: [tick('walk', T, 85)] }
    expect(habitAfter(after, h, difference(after, l, null)[0])).toBe(20)
    expect(difference(d, l, { ...l, links: [on('habits', 'walk', 1800, 30)] })).toMatchObject([{ by: -35 }])
    expect(difference(d, l, { ...l, day: D(11) }).map(a => [a.day, a.by])).toEqual([[T, -65], [D(11), 65]])
    expect(difference(d, l, l)).toEqual([])
    expect(difference(data(), l, null)).toEqual([])
    // Never below nothing, when the habit was changed by hand in between.
    expect(habitAfter(d, h, { link: hl, day: T, by: -65 })).toBe(0)
  })
  it('adds to an earlier day of a goal, and to what came after', () => {
    expect(goalAfter(d, book, { link: gl, day: D(3), by: 10 }, T)).toEqual([{ day: D(3), value: 10, fed: 0 }, { day: D(5), value: 250, fed: 0 }])
    const down = goal('book', { from: 80, target: 70 })
    expect(goalAfter(data({ goals: [down] }), down, { link: gl, day: T, by: 2 }, T)[0].value).toBe(78)
  })
  it('doesn’t give a goal twice what its habit already gives it', () => {
    const fed = { ...h, feeds: [{ goalId: 'fit', from: D(1), to: null }] }, x = { ...d, habits: [fed] }, l = draft(newStopwatch(t0, [hl, { table: 'goals', id: 'fit' }]), t0 + 60 * M, x)
    expect(l.links.map(k => k.amount)).toEqual([60, null])
  })
  it('gives a step its own time, and the whole routine all of it', () => {
    const s = (id: string, links: typeof hl[]) => ({ id, kind: 'step' as const, name: id, icon: '', color: '', seconds: 600, wait: false, sound: '', links, focus: false })
    const c = upTo(newRoutine(t0, { ...by('tabata'), id: 'm', items: [s('a', [hl]), s('b', [])] }, [{ table: 'habits', id: 'plain' }]), t0 + 60 * M)
    expect(draft(c, t0 + 60 * M).links.map(x => [x.id, x.seconds])).toEqual([['plain', 1200], ['walk', 600]])
    // Skipped at once, it isn't mentioned.
    expect(draft(upTo(skip(newRoutine(t0, { ...by('tabata'), id: 'm', items: [s('a', [hl]), s('b', [])] }, []), t0), t0 + 60 * M), t0 + 60 * M).links).toEqual([])
  })
  it('only keeps a Pomodoro without a link', () => {
    const p = draft(upTo(newRoutine(t0, by(POMODORO), []), t0 + 60 * M), t0 + 60 * M)
    expect([p.rounds, isPomodoro(p), canKeep(p), canKeep({ ...p, rounds: 0 }), canKeep(log({})), roundsPerDay([p, p]).get(T)]).toEqual([1, true, true, false, false, 2])
  })
  it('counts for the day it started', () => expect(clockDay(newStopwatch(new Date(2026, 2, 12, 23, 30).getTime(), []))).toBe(T))
  it('adds up for everything above, once', () => {
    const x = { ...d, tasks: [task('p', { isProject: true, goalId: 'fit' }), task('s', { projectId: 'p' })], timeLogs: [log({ links: [on('habits', 'walk', 3900), on('tasks', 's', 1200)] }), log({ id: 'm', day: D(11), links: [on('tasks', 's', 600)] })] }
    expect([...timeOn(x, { table: 'visions', id: 'v' })]).toEqual([[T, 3900], [D(11), 600]])
    expect([timeOn(x, { table: 'tasks', id: 'p' }).get(T), timeOn(x, { table: 'goals', id: 'fit' }).get(T), timeOn(x, { table: 'goals', id: 'book' }).size]).toEqual([1200, 3900, 0])
    const groups = grouped('logs', x.timeLogs, 'item', x, T).filter(g => g.items.length)
    expect(groups.map(g => [g.name, g.items.length])).toEqual([['s', 2], ['walk', 1]])
    const q = (field: string, v: string) => x.timeLogs.filter(l => matches('logs', l, { where: [[{ field, not: false, values: [v] }]], sort: [], group: null }, x, T)).length
    expect([q('goal', 'fit'), q('project', 'p'), q('what', 'habits'), q('vision', 'v'), q('source', 'By hand')]).toEqual([2, 2, 1, 2, 2])
  })
  it('offers what was used most, then what is pressing, without finished things', () => {
    const x = { ...d, tasks: [task('late', { day: D(1) }), task('done', { doneDay: T }), task('frog', { day: T, frog: T })], timeLogs: [log({ links: [on('habits', 'walk', 60)] })] }, s = suggestions(x, T)
    expect([s.used.map(l => l.id), s.pressing.map(l => l.id)]).toEqual([['walk'], ['frog', 'plain', 'late']])
    expect(searchLinks(linkables(x), 'done')).toEqual([])
    expect(searchLinks(linkables(x), 'LAT').map(l => l.id)).toEqual(['late'])
    expect(linkables(x, true).some(l => l.table === 'habits')).toBe(false)
  })
  it('is read back as it was written', () => {
    const c = upTo(newRoutine(t0, by('tabata'), [hl]), t0 + 10 * M)
    expect([readable('clock', c), readable('clock', { ...c, routine: null }), readable('timeLogs', draft(c, t0 + 10 * M)), ...routines.map(r => readable('routines', r)), readable('holidays', off(T)), readable('tasks', task('a', { pending: wait({ link: gl }), waited: [{ from: T, to: T, was: null }] })), readable('tasks', { ...task('a'), pending: undefined })]).toEqual([true, false, true, true, true, true, true, true, true, false])
  })
  it('suggests nothing for a habit that is done', () => expect(suggested(effectOn({ ...d, checkins: [tick('plain', T)] }, { table: 'habits', id: 'plain' }, T), 60)).toBeNull())
})
