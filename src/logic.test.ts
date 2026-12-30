import { describe, expect, it } from 'vitest'
import { activity, addDays, checkinId, momentum, newer, parseBackup, range, type Checkin, type Habit } from './logic'

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Read', color: 0, days: [0, 1, 2, 3, 4, 5, 6], createdDay: '2026-03-01',
  dreamId: null, updatedAt: 1, deleted: false, ...over,
})
const tick = (day: string, habitId = 'h'): Checkin => ({ id: checkinId(habitId, day), habitId, day, updatedAt: 1, deleted: false })
const last = (h: Habit[], c: Checkin[], today: string) => momentum(h, c, today).at(-1)!.value

describe('days', () => {
  it('crosses months, years and clock changes without skipping', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(range('2026-03-01', '2026-11-30')).toHaveLength(275)
  })
})

describe('momentum', () => {
  it('rises with every day done', () => {
    const v = momentum([habit()], range('2026-03-01', '2026-03-07').map(d => tick(d)), '2026-03-07').map(p => p.value)
    expect(v[0]).toBeCloseTo(10)
    expect(v[6]).toBeCloseTo(52.17, 1)
  })
  it('loses a tenth on a missed day, never everything', () => {
    const c = range('2026-03-01', '2026-03-10').map(d => tick(d))
    const before = last([habit()], c, '2026-03-10')
    expect(last([habit()], c, '2026-03-12')).toBeCloseTo(before * 0.9)
  })
  it('does not punish today before it is over', () => {
    const c = range('2026-03-01', '2026-03-10').map(d => tick(d))
    expect(last([habit()], c, '2026-03-11')).toBeCloseTo(last([habit()], c, '2026-03-10'))
  })
  it('ignores unplanned days', () => {
    const monday = habit({ days: [1], createdDay: '2026-03-02' })
    expect(last([monday], [tick('2026-03-02')], '2026-03-08')).toBeCloseTo(10)
  })
  it('does not drop when a new habit is added', () => {
    const c = range('2026-03-01', '2026-03-10').map(d => tick(d))
    const added = [habit(), habit({ id: 'n', createdDay: '2026-03-10' })]
    expect(last(added, c, '2026-03-10')).toBeGreaterThanOrEqual(last([habit()], c, '2026-03-09'))
  })
  it('is empty with no habits', () => expect(momentum([], [], '2026-03-01')).toEqual([]))
})

it('counts habits and tasks as activity', () => {
  const t = { id: 't', title: 'x', createdAt: 1, day: null, doneDay: '2026-03-01', projectId: null, updatedAt: 1, deleted: false }
  expect(activity([tick('2026-03-01')], [t, { ...t, doneDay: null }]).get('2026-03-01')).toBe(2)
})

it('merging keeps the latest edit', () => {
  const r = (id: string, updatedAt: number) => ({ id, updatedAt, deleted: false })
  expect(newer([r('a', 5), r('b', 5)], [r('a', 4), r('b', 6), r('c', 1)]).map(x => x.id)).toEqual(['b', 'c'])
})

describe('backup', () => {
  it('reads its own format', () => {
    const data = { habits: [habit()], checkins: [tick('2026-03-01')], tasks: [] }
    expect(parseBackup(JSON.stringify({ app: 'yagmi', version: 1, ...data }))).toEqual(data)
  })
  it('refuses anything else', () => {
    for (const t of ['nope', '{}', 'null', '{"app":"yagmi","version":1,"habits":[{}],"checkins":[],"tasks":[]}'])
      expect(() => parseBackup(t)).toThrow('not a YAGMI backup')
  })
})
