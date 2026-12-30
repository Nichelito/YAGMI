import { describe, expect, it } from 'vitest'
import {
  activity, addDays, areaScores, attention, checkinId, clock, columns, daySummary, DEFAULT_AREAS, goalState, habitRate, levelFor, momentum, nameDay, newer, parseBackup,
  parseTime, periodEnd, periodStart, placed, portion, quarterFrom, range, standing, streak, tasksToday, toggled, total,
  type Checkin, type Data, type Goal, type GoalLog, type Habit, type Level, type Task,
} from './logic'

const EVERY = [0, 1, 2, 3, 4, 5, 6]
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Read', icon: '', color: 0, areaId: null, order: 0, schedule: { kind: 'days', days: EVERY }, measure: null,
  createdDay: '2026-03-01', updatedAt: 1, deleted: false, ...over,
})
const tick = (day: string, level: Level = 2, habitId = 'h', amount: number | null = null): Checkin =>
  ({ id: checkinId(habitId, day), habitId, day, level, amount, updatedAt: 1, deleted: false })
const task = (over: Partial<Task> = {}): Task =>
  ({ id: 't', title: 'x', createdAt: 1, areaId: null, priority: 0, day: null, span: 'day', start: null, minutes: 60, doneDay: null, isProject: false, projectId: null, goalId: null, updatedAt: 1, deleted: false, ...over })
const goal = (over: Partial<Goal> = {}): Goal =>
  ({ id: 'g', name: 'Earn', areaId: null, unit: '€', from: 0, target: 1000, createdDay: '2026-03-01', due: '2026-06-09', dream: '', updatedAt: 1, deleted: false, ...over })
const log = (day: string, value: number): GoalLog => ({ id: `g:${day}`, goalId: 'g', day, value, updatedAt: 1, deleted: false })
const data = (over: Partial<Data> = {}): Data => ({ areas: DEFAULT_AREAS, habits: [], checkins: [], tasks: [], goals: [], goalLogs: [], ...over })
const sets = { unit: 'sets', target: 12, levels: { min: 6, bonus: 15 } }
const last = (h: Habit[], c: Checkin[], today: string) => momentum(h, c, today).at(-1)!.value
const tenDays = range('2026-03-01', '2026-03-10').map(d => tick(d))
// 2026-03-02 is a Monday.
const weekly = habit({ schedule: { kind: 'week', times: 3 }, createdDay: '2026-03-02' })

describe('days', () => {
  it('crosses months, years and clock changes without skipping', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(range('2026-03-01', '2026-11-30')).toHaveLength(275)
  })
  it('knows where weeks and months begin and end', () => {
    expect([periodStart('week', '2026-03-08'), periodEnd('week', '2026-03-08')]).toEqual(['2026-03-02', '2026-03-08'])
    expect([periodStart('month', '2028-02-10'), periodEnd('month', '2028-02-10')]).toEqual(['2028-02-01', '2028-02-29'])
  })
})

describe('momentum', () => {
  it('rises with every day done', () => {
    const v = momentum([habit()], tenDays, '2026-03-07').map(p => p.value)
    expect(v[0]).toBeCloseTo(10)
    expect(v[6]).toBeCloseTo(52.17, 1)
  })
  it('loses a tenth on a missed day, never everything', () =>
    expect(last([habit()], tenDays, '2026-03-12')).toBeCloseTo(last([habit()], tenDays, '2026-03-10') * 0.9))
  it('does not punish today before it is over', () =>
    expect(last([habit()], tenDays, '2026-03-11')).toBeCloseTo(last([habit()], tenDays, '2026-03-10')))
  it('ignores unplanned days', () =>
    expect(last([habit({ schedule: { kind: 'days', days: [1] }, createdDay: '2026-03-02' })], [tick('2026-03-02')], '2026-03-08')).toBeCloseTo(10))
  it('does not drop when a new habit is added', () =>
    expect(last([habit(), habit({ id: 'n', createdDay: '2026-03-10' })], tenDays, '2026-03-10')).toBeGreaterThanOrEqual(last([habit()], tenDays, '2026-03-09')))
  it('rises even at the minimum, and more at the bonus', () => {
    const at = (l: Level) => last([habit()], [...tenDays, tick('2026-03-11', l)], '2026-03-11')
    const before = last([habit()], tenDays, '2026-03-10')
    expect(at(1)).toBeGreaterThan(before)
    expect(at(2)).toBeGreaterThan(at(1))
    expect(at(3)).toBeGreaterThan(at(2))
  })
  it('counts missing days of a week only once the week is over', () => {
    const one = [tick('2026-03-03')]
    expect(last([weekly], one, '2026-03-08')).toBeCloseTo(10)
    expect(last([weekly], one, '2026-03-09')).toBeCloseTo(10 * 0.9 * 0.9)
  })
  it('does not punish the week a habit was created in', () =>
    expect(last([{ ...weekly, createdDay: '2026-03-04' }], [tick('2026-03-04')], '2026-03-09')).toBeCloseTo(10))
  it('is empty with no habits', () => expect(momentum([], [], '2026-03-01')).toEqual([]))
})

describe('days per week or month', () => {
  it('is expected only when every remaining day is needed', () => {
    expect(standing(weekly, [], '2026-03-05')).toEqual({ due: false, count: 0, times: 3 })
    expect(standing(weekly, [], '2026-03-06').due).toBe(true)
    expect(standing(weekly, [tick('2026-03-02')], '2026-03-06').due).toBe(false)
  })
  it('stays expected after being ticked that day', () =>
    expect(standing(weekly, [tick('2026-03-06')], '2026-03-06')).toEqual({ due: true, count: 1, times: 3 }))
  it('is never expected once the number is reached', () =>
    expect(standing(weekly, ['02', '03', '04'].map(d => tick(`2026-03-${d}`)), '2026-03-08').due).toBe(false))
})

describe('streaks', () => {
  it('keeps the best after a break and waits for today', () => {
    const c = [...range('2026-03-01', '2026-03-05'), '2026-03-07', '2026-03-08'].map(d => tick(d, 1))
    expect(streak(habit(), c, '2026-03-09')).toEqual({ current: 2, best: 5, unit: 'day' })
    expect(streak(habit(), c, '2026-03-10').current).toBe(0)
  })
  it('steps over days that are not planned', () =>
    expect(streak(habit({ schedule: { kind: 'days', days: [1, 3] }, createdDay: '2026-03-02' }), ['02', '04', '09'].map(d => tick(`2026-03-${d}`)), '2026-03-10').current).toBe(3))
  it('counts weeks that reached their number', () => {
    const c = ['02', '03', '04', '09', '11', '13', '16'].map(d => tick(`2026-03-${d}`))
    expect(streak(weekly, c, '2026-03-17')).toEqual({ current: 2, best: 2, unit: 'week' })
    expect(streak(weekly, c, '2026-03-23')).toEqual({ current: 0, best: 2, unit: 'week' })
  })
  it('counts months', () =>
    expect(streak(habit({ schedule: { kind: 'month', times: 1 } }), [tick('2026-03-20'), tick('2026-04-02')], '2026-05-01')).toEqual({ current: 2, best: 2, unit: 'month' }))
})

it('counts habits and tasks as activity', () =>
  expect(activity([tick('2026-03-01')], [task({ doneDay: '2026-03-01' }), task()]).get('2026-03-01')).toBe(2))

describe('amounts', () => {
  it('decides the level', () => {
    expect([0, 5, 6, 12, 14, 15, 40].map(n => levelFor(sets, n))).toEqual([0, 0, 1, 2, 2, 3, 3])
    expect([19, 20, 50].map(n => levelFor({ unit: 'pages', target: 20, levels: null }, n))).toEqual([0, 2, 2])
  })
  it('shows how far along an unfinished amount is', () => {
    expect(portion(habit({ measure: sets }), tick('2026-03-01', 0, 'h', 3))).toBeCloseTo(0.5)
    expect(portion(habit({ measure: sets }), tick('2026-03-01', 1, 'h', 6))).toBe(1)
  })
  it('adds up everything entered, also what was not enough', () => {
    const c = [tick('2026-03-01', 2, 'h', 12), tick('2026-03-02', 0, 'h', 3.5)]
    expect(total(habit({ measure: sets }), c)).toEqual({ n: 15.5, unit: 'sets' })
    expect(total(habit(), c)).toEqual({ n: 1, unit: 'time' })
  })
  it('an unfinished day keeps momentum level but does not extend a streak', () => {
    const c = [...tenDays, tick('2026-03-11', 0, 'h', 3)]
    expect(last([habit()], c, '2026-03-12')).toBeCloseTo(last([habit()], tenDays, '2026-03-10'))
    expect(streak(habit(), c, '2026-03-12').current).toBe(0)
  })
})

describe('area scores', () => {
  it('is the share of planned habits done', () => {
    expect(habitRate(habit(), tenDays, '2026-03-21')).toBeCloseTo(0.5)
    expect(habitRate(weekly, ['02', '03'].map(d => tick(`2026-03-${d}`)), '2026-03-15')).toBeCloseTo(2 / 6)
    expect(habitRate(habit({ createdDay: '2026-03-21' }), [], '2026-03-21')).toBeNull()
  })
  it('averages the habits of an area and leaves empty areas out', () => {
    const s = areaScores(data({ habits: [habit({ areaId: 'health' }), habit({ id: 'b', areaId: 'health' })], checkins: tenDays }), '2026-03-11')
    expect(s.map(x => x.score)).toEqual([50, null, null, null, null])
  })
})

describe('planning', () => {
  it('moves unfinished tasks along, without their time', () => {
    expect(placed(task({ day: '2026-03-03', start: 600 }), '2026-03-05')).toEqual({ day: '2026-03-05', start: null, late: true })
    expect(placed(task({ day: '2026-03-02', span: 'week' }), '2026-03-05')).toEqual({ day: '2026-03-02', start: null, late: false })
    expect(placed(task({ day: '2026-03-02', span: 'week' }), '2026-03-11')).toEqual({ day: '2026-03-09', start: null, late: true })
  })
  it('lists today by time, then priority, with finished ones last', () => {
    const d = '2026-03-05'
    const list = [task({ id: 'done', day: d, doneDay: d }), task({ id: 'low', day: d }), task({ id: 'high', day: d, priority: 3 }), task({ id: 'nine', day: d, start: 540 }),
      task({ id: 'week', day: '2026-03-02', span: 'week' }), task({ id: 'project', day: d, isProject: true }), task({ id: 'inbox' })]
    expect(tasksToday(list, d).map(t => t.id)).toEqual(['nine', 'high', 'low', 'done'])
  })
  it('puts a finished task on the day it was finished', () => {
    expect(toggled(task({ day: '2026-03-09', start: 600 }), '2026-03-05')).toEqual({ doneDay: '2026-03-05', day: '2026-03-05', span: 'day', start: null })
    expect(toggled(task({ day: '2026-03-05', start: 600 }), '2026-03-05').start).toBe(600)
  })
  it('looks three months ahead, week by week', () => {
    const q = quarterFrom('2026-12-30')
    expect(q.map(m => m.month)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01'])
    expect(q[0].weeks.at(-1)).toBe('2026-12-28')
    expect(q[1].weeks).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'])
    expect(quarterFrom('2027-01-02')[0].month).toBe('2026-12-01')
  })
  it('puts overlapping entries side by side', () => {
    const c = columns([{ id: 'a', start: 540, minutes: 60 }, { id: 'b', start: 570, minutes: 60 }, { id: 'c', start: 600, minutes: 30 }, { id: 'd', start: 700, minutes: 30 }])
    expect([...c]).toEqual([['a', { col: 0, cols: 2 }], ['b', { col: 1, cols: 2 }], ['c', { col: 0, cols: 2 }], ['d', { col: 0, cols: 1 }]])
  })
  it('reads times the way people type them', () => {
    expect(['9', '9:30', '930', '14h30', '14h', '2pm', '12am', '0:05'].map(parseTime)).toEqual([540, 570, 570, 870, 840, 840, 0, 5])
    expect(['25', '9:75', 'soon', '', '13pm'].map(parseTime)).toEqual([null, null, null, null, null])
    expect(clock(545)).toBe('09:05')
  })
  it('names days', () =>
    expect(['2026-03-04', '2026-03-05', '2026-03-06', '2026-03-09', '2026-04-20', '2027-01-02'].map(d => nameDay(d, '2026-03-05'))).toEqual(['yesterday', 'today', 'tomorrow', 'Monday', 'Apr 20', 'Jan 2, 2027']))
})

describe('goals', () => {
  it('compares progress with the time that has passed', () => {
    expect(goalState(goal(), [], '2026-03-05').status).toBe('on track')
    expect(goalState(goal(), [log('2026-04-01', 300)], '2026-04-20')).toMatchObject({ value: 300, status: 'behind', daysLeft: 50, perWeek: 98 })
    expect(goalState(goal(), [log('2026-04-01', 500)], '2026-04-20').status).toBe('on track')
    expect(goalState(goal(), [log('2026-04-01', 500)], '2026-07-01').status).toBe('late')
    expect(goalState(goal(), [log('2026-04-01', 1000)], '2026-07-01').status).toBe('reached')
  })
  it('works downwards too', () =>
    expect(goalState(goal({ from: 90, target: 80 }), [log('2026-03-10', 85)], '2026-03-10').portion).toBe(0.5))
})

describe('the day', () => {
  it('counts part of a habit for an unfinished amount', () => {
    const s = daySummary(data({
      habits: [habit(), habit({ id: 'w', measure: sets }), weekly].map((h, i) => ({ ...h, id: ['h', 'w', 'k'][i] })),
      checkins: [tick('2026-03-10'), tick('2026-03-10', 0, 'w', 3)], tasks: [task({ day: '2026-03-10' })],
    }), '2026-03-10')
    expect(s.habits).toEqual({ value: 1.5, done: 1, total: 2 })
    expect(s.all).toEqual({ value: 1.5, done: 1, total: 3 })
    expect(s.leveled).toEqual({ total: 1, target: 0, bonus: 0 })
  })
  it('puts late things first in what needs attention', () => {
    const a = attention(data({
      tasks: [task({ id: 'hi', priority: 3 }), task({ id: 'late', day: '2026-03-08' }), task({ id: 'p', isProject: true, day: '2026-03-12' }), task({ id: 'calm', day: '2026-03-11' })],
      goals: [goal({ due: '2026-03-20' })],
    }), '2026-03-10')
    expect(a.map(x => [x.id, x.why])).toEqual([['late', 'Late, was planned for Sunday'], ['p', 'Due Thursday'], ['g', 'Behind pace'], ['hi', 'High priority, no day yet']])
  })
})

it('merging keeps the latest edit', () => {
  const r = (id: string, updatedAt: number) => ({ id, updatedAt, deleted: false })
  expect(newer([r('a', 5), r('b', 5)], [r('a', 4), r('b', 6), r('c', 1)]).map(x => x.id)).toEqual(['b', 'c'])
})

describe('backup', () => {
  const file = (version: number, d: object) => JSON.stringify({ app: 'yagmi', version, ...d })
  it('reads its own format', () => {
    const d = data({ habits: [habit({ measure: sets }), weekly], checkins: [tick('2026-03-01', 0, 'h', 4)], tasks: [task()], goals: [goal()], goalLogs: [log('2026-03-02', 5)] })
    expect(parseBackup(file(3, d))).toEqual(d)
  })
  it('reads backups from the first version', () => {
    const b = parseBackup(file(1, {
      habits: [{ id: 'h', name: 'Read', color: 0, days: [1, 2], createdDay: '2026-03-01', dreamId: null, updatedAt: 7, deleted: false }],
      checkins: [{ id: 'h:2026-03-01', habitId: 'h', day: '2026-03-01', updatedAt: 1, deleted: false }],
      tasks: [{ id: 't', title: 'x', createdAt: 1, day: null, doneDay: null, projectId: null, updatedAt: 1, deleted: false }],
    }))
    expect(b).toEqual(data({ habits: [habit({ schedule: { kind: 'days', days: [1, 2] }, updatedAt: 7 })], checkins: [tick('2026-03-01')], tasks: [task()] }))
  })
  it('reads backups from the second version', () => {
    const old = { id: 'h', name: 'Read', icon: '', color: 0, areaId: null, order: 0, schedule: { kind: 'days', days: EVERY }, createdDay: '2026-03-01', dreamId: null, updatedAt: 1, deleted: false }
    const own = { ...DEFAULT_AREAS[4], id: 'mine', order: 9 }
    const b = parseBackup(file(2, {
      areas: [...DEFAULT_AREAS.slice(0, 4), own], habits: [{ ...old, levels: { unit: 'sets', amounts: [6, 12, 15] } }], checkins: [tick('2026-03-01', 3, 'h', 15)],
      tasks: [{ id: 't', title: 'x', createdAt: 1, areaId: 'work', day: '2026-03-01', doneDay: null, projectId: null, updatedAt: 1, deleted: false }],
    }))
    expect(b.habits).toEqual([habit({ measure: sets })])
    expect(b.tasks).toEqual([task({ areaId: 'work', day: '2026-03-01' })])
    expect(b.areas.map(a => a.id)).toEqual(['health', 'relationship', 'work', 'fun', 'mine'])
  })
  it('refuses anything else', () => {
    for (const t of ['nope', '{}', 'null', file(1, { habits: [{}], checkins: [], tasks: [] }), file(2, { habits: [], checkins: [], tasks: [] }), file(3, { ...data(), goals: [{ id: 'g', updatedAt: 1, deleted: false }] })])
      expect(() => parseBackup(t)).toThrow('not a YAGMI backup')
    expect(() => parseBackup(file(9, {}))).toThrow('newer version')
  })
})
