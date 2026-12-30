import { describe, expect, it } from 'vitest'
import { activity, addDays, areaCounts, checkinId, DEFAULT_AREAS, momentum, newer, parseBackup, periodEnd, periodStart, range, standing, streak, type Checkin, type Habit, type Level, type Task } from './logic'

const EVERY = [0, 1, 2, 3, 4, 5, 6]
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Read', icon: '', color: 0, areaId: null, order: 0, schedule: { kind: 'days', days: EVERY }, levels: null,
  createdDay: '2026-03-01', dreamId: null, updatedAt: 1, deleted: false, ...over,
})
const tick = (day: string, level: Level = 2, habitId = 'h'): Checkin =>
  ({ id: checkinId(habitId, day), habitId, day, level, amount: null, updatedAt: 1, deleted: false })
const task = (over: Partial<Task> = {}): Task =>
  ({ id: 't', title: 'x', createdAt: 1, areaId: null, day: null, doneDay: null, projectId: null, updatedAt: 1, deleted: false, ...over })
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

it('counts what was finished in each area', () => {
  const m = areaCounts({ areas: [], habits: [habit({ areaId: 'health' })], checkins: [tick('2026-03-01'), tick('2026-03-05')], tasks: [task({ doneDay: '2026-03-05' })] }, '2026-03-02')
  expect([...m]).toEqual([['health', 1], [null, 1]])
})

it('merging keeps the latest edit', () => {
  const r = (id: string, updatedAt: number) => ({ id, updatedAt, deleted: false })
  expect(newer([r('a', 5), r('b', 5)], [r('a', 4), r('b', 6), r('c', 1)]).map(x => x.id)).toEqual(['b', 'c'])
})

describe('backup', () => {
  it('reads its own format', () => {
    const data = { areas: DEFAULT_AREAS, habits: [habit({ levels: { unit: 'sets', amounts: [6, 12, 15] } }), weekly], checkins: [tick('2026-03-01', 3)], tasks: [task()] }
    expect(parseBackup(JSON.stringify({ app: 'yagmi', version: 2, ...data }))).toEqual(data)
  })
  it('reads backups from the first version', () => {
    const b = parseBackup(JSON.stringify({
      app: 'yagmi', version: 1,
      habits: [{ id: 'h', name: 'Read', color: 0, days: [1, 2], createdDay: '2026-03-01', dreamId: null, updatedAt: 7, deleted: false }],
      checkins: [{ id: 'h:2026-03-01', habitId: 'h', day: '2026-03-01', updatedAt: 1, deleted: false }],
      tasks: [{ id: 't', title: 'x', createdAt: 1, day: null, doneDay: null, projectId: null, updatedAt: 1, deleted: false }],
    }))
    expect(b.habits[0]).toEqual(habit({ schedule: { kind: 'days', days: [1, 2] }, updatedAt: 7 }))
    expect(b.checkins[0]).toEqual(tick('2026-03-01'))
    expect(b.tasks[0]).toEqual(task())
  })
  it('refuses anything else', () => {
    for (const t of ['nope', '{}', 'null', '{"app":"yagmi","version":1,"habits":[{}],"checkins":[],"tasks":[]}', '{"app":"yagmi","version":2,"habits":[],"checkins":[],"tasks":[]}'])
      expect(() => parseBackup(t)).toThrow('not a YAGMI backup')
  })
})
