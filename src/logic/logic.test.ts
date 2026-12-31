import { afterEach, describe, expect, it } from 'vitest'
import {
  activity, addDays, anchorFor, areaScores, attention, clock, COLORS, columns, dateSpan, daySummary, DEFAULT_AREAS, fedBy, fireDays, goalState, GREY, habitRate, isSlot, levelFor, longDate, lookOf,
  momentum, nameDay, newer, ownOf, parseBackup, parseTime, placed, quarterFrom, range, replan, ruleOn, setCalendar, setFeed, standing, streak, tasksOn, toggled, total, trendOf, visionOf, weekNumber, weekOf, withRule,
  type Checkin, type Data, type Every, type Goal, type GoalLog, type Habit, type Level, type Measure, type Rule, type Task, type Vision,
} from '.'

const ALL = [0, 1, 2, 3, 4, 5, 6], stamp = { updatedAt: 1, deleted: false }
const daily: Every = { kind: 'day', days: ALL }
const rule = (every: Every = daily, over: Partial<Rule> = {}): Rule => ({ from: '2026-03-01', must: true, every, measure: null, ...over })
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Read', icon: '📖', color: '', areaId: null, visionId: null, goalId: null, override: false, order: 0, moment: 'any',
  createdDay: over.rules?.[0].from ?? '2026-03-01', endDay: null, rules: [rule()], feeds: [], ...stamp, ...over,
})
const tick = (day: string, level: Level = 2, habitId = 'h', amount: number | null = null): Checkin => ({ id: `${habitId}:${day}`, habitId, day, level, amount, ...stamp })
const own = (c: Checkin[], id = 'h') => ownOf(c, id)
const task = (over: Partial<Task> = {}): Task => ({
  id: 't', title: 'x', createdAt: 1, icon: '', color: '', areaId: null, visionId: null, goalId: null, override: false, priority: 0, day: null, span: 'day', start: null, minutes: 60,
  doneDay: null, isProject: false, persistent: false, projectId: null, missed: [], ...stamp, ...over,
})
const vision = (over: Partial<Vision> = {}): Vision => ({ id: 'v', name: 'Actor', text: '', image: null, icon: '🎬', color: '#112233', areaId: 'work', order: 0, createdDay: '2026-03-01', doneDay: null, ...stamp, ...over })
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g', name: 'Pages', visionId: null, override: false, icon: '', color: '', areaId: null, unit: 'pages', from: 0, target: 1000, createdDay: '2026-03-01', due: '2026-06-09', doneDay: null, doneValue: null, ...stamp, ...over,
})
const log = (day: string, value: number, fed = 0): GoalLog => ({ id: `g:${day}`, goalId: 'g', day, value, fed, ...stamp })
const data = (over: Partial<Data> = {}): Data => ({ areas: DEFAULT_AREAS, visions: [], habits: [], pastHabits: [], checkins: [], tasks: [], goals: [], goalLogs: [], profile: null, ...over })
const sets: Measure = { unit: 'sets', target: 12, levels: { min: 6, bonus: 15 }, per: 'time' }
const last = (h: Habit[], c: Checkin[], today: string) => momentum(h, c, today).at(-1)!.value
const tenDays = range('2026-03-01', '2026-03-10').map(d => tick(d))
// 2026-03-02 is a Monday.
const D = (n: number) => `2026-03-${String(n).padStart(2, '0')}`
afterEach(() => setCalendar(1, true))

describe('dates', () => {
  it('crosses months, years and clock changes without skipping', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(range('2026-03-01', '2026-11-30')).toHaveLength(275)
  })
  it('starts weeks on Monday or Sunday', () => {
    expect([weekOf(D(8)), weekNumber('2026-12-31'), weekNumber('2027-01-03'), weekNumber('2027-01-04')]).toEqual([D(2), 53, 53, 1])
    setCalendar(0, true)
    expect([weekOf(D(8)), weekNumber('2026-12-31'), weekNumber('2027-01-03')]).toEqual([D(8), 1, 2])
  })
  it('writes dates and times in one way', () => {
    expect(longDate('2026-12-31')).toBe('Thursday, December 31 2026')
    expect(dateSpan('2026-12-28', '2027-01-03')).toBe('Dec 28 – Jan 3 2027')
    expect(['2026-03-04', '2026-03-05', '2026-03-09', '2027-01-02'].map(d => nameDay(d, D(5)))).toEqual(['yesterday', 'today', 'Monday', 'Jan 2 2027'])
    expect([clock(545), clock(0)]).toEqual(['09:05', '00:00'])
    setCalendar(1, false)
    expect([clock(545), clock(0), clock(870)]).toEqual(['9:05 AM', '12:00 AM', '2:30 PM'])
  })
  it('reads times the way people type them', () => {
    expect(['9', '9:30', '930', '14h30', '2pm', '12am', '9:05 AM'].map(parseTime)).toEqual([540, 570, 570, 870, 840, 0, 545])
    expect(['25', '9:75', 'soon', ''].map(parseTime)).toEqual([null, null, null, null])
  })
  it('looks three months ahead, week by week', () => {
    const q = quarterFrom('2026-12-30')
    expect(q.map(m => m.month)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01'])
    expect(q[1].weeks).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'])
    setCalendar(0, true)
    expect(quarterFrom('2026-12-30')[1].weeks[0]).toBe('2027-01-03')
  })
})

describe('momentum', () => {
  it('rises when done and loses a tenth on a miss, never everything', () => {
    expect(momentum([habit()], tenDays, D(7)).map(p => p.value)[6]).toBeCloseTo(52.17, 1)
    expect(last([habit()], tenDays, D(12))).toBeCloseTo(last([habit()], tenDays, D(10)) * 0.9)
  })
  it('does not punish today before it is over', () => expect(last([habit()], tenDays, D(11))).toBeCloseTo(last([habit()], tenDays, D(10))))
  it('rises even at commit, and more at the bonus', () => {
    const at = (l: Level) => last([habit()], [...tenDays, tick(D(11), l)], D(11)), before = last([habit()], tenDays, D(10))
    expect(before < at(1) && at(1) < at(2) && at(2) < at(3)).toBe(true)
  })
  it('settles at the share of musts kept', () => {
    const c = range('2026-03-01', '2027-03-01').filter((_, i) => i % 5).map(d => tick(d))
    expect(last([habit()], c, '2027-03-01')).toBeGreaterThan(74)
    expect(last([habit()], c, '2027-03-01')).toBeLessThan(85)
  })
  it('nice-tos never lower it and add only a little', () => {
    const nice = habit({ id: 'n', rules: [rule(daily, { must: false })] })
    expect(last([habit(), nice], tenDays, D(10))).toBeCloseTo(last([habit()], tenDays, D(10)))
    const gain = last([habit(), nice], [...tenDays, tick(D(10), 2, 'n')], D(10)) - last([habit()], tenDays, D(10))
    expect(gain).toBeGreaterThan(0)
    expect(gain).toBeLessThan(1.5)
  })
  it('keeps the past of a deleted habit', () => {
    const gone = habit({ endDay: D(11), deleted: true })
    expect(last([gone], tenDays, D(20))).toBeCloseTo(last([habit()], tenDays, D(10)))
  })
  it('has a trend that lags on purpose', () => {
    const p = (...v: number[]) => v.map((value, i) => ({ day: D(i + 1), value }))
    expect(trendOf(p(10, 20, 20))).toBe('up') // the morning after a good day
    expect(trendOf(p(30, 27, 27))).toBe('flat')
    expect(trendOf(p(50, 45, 41, 37, 37))).toBe('down')
    expect(trendOf(p(50, 45, 41, 37, 39))).toBe('up')
  })
  it('counts days on fire', () => {
    const p = [91, 92, 80, 90, 95, 96].map((value, i) => ({ day: D(i + 1), value }))
    expect(fireDays(p)).toEqual({ current: 3, best: 3, total: 5 })
    expect(range(D(1), D(31)).findIndex((_, i) => momentum([habit()], range(D(1), D(31)).map(d => tick(d)), D(31))[i].value >= 90) + 1).toBe(22)
  })
})

describe('changing a habit', () => {
  const nice = { must: false, every: daily, measure: null }
  it('counts from today and leaves the past as it was', () => {
    const changed = habit({ rules: withRule(habit(), nice, D(20)) })
    expect(momentum([changed], tenDays, D(19))).toEqual(momentum([habit()], tenDays, D(19)))
    expect(last([changed], tenDays, D(25))).toBeCloseTo(last([habit()], tenDays, D(20)))
    expect([ruleOn(changed, D(19)).must, ruleOn(changed, D(20)).must]).toEqual([true, false])
  })
  it('replaces a change made the same day, and corrects a new habit in place', () => {
    const once = habit({ rules: withRule(habit(), nice, D(20)) })
    expect(withRule(once, { ...nice, must: true }, D(20))).toHaveLength(2)
    expect(withRule(habit({ rules: [rule(daily, { from: D(20) })] }), nice, D(20))).toEqual([{ from: D(20), ...nice }])
    const same = habit()
    expect(withRule(same, { must: true, every: daily, measure: null }, D(20))).toBe(same.rules)
  })
})

describe('weekly review on Sunday or Monday', () => {
  const review = habit({ rules: [rule({ kind: 'week', days: [0, 1], times: 1, anchor: anchorFor([0, 1], 1) })] }) // created on Sunday, March 1
  it('treats days that touch across the week as one slot', () => {
    expect(anchorFor([0, 1], 1)).toBe(0)
    expect(anchorFor([1, 3, 5], 1)).toBe(1)
    expect(anchorFor([6, 0, 1], 1)).toBe(6)
    expect(anchorFor([0, 6], 0)).toBe(6)
    expect(anchorFor(ALL, 1)).toBe(1)
  })
  it('counts a Monday review for the week before, and the next Sunday for its own', () => {
    const c = [tick(D(9)), tick(D(15)), tick(D(1))] // Sunday 1, Monday 9, Sunday 15
    expect(streak(review, own(c), D(16))).toEqual({ current: 3, best: 3, unit: 'week' })
  })
  it('shows on both days until it is done, and only insists on the last', () => {
    const on = (d: number, c: Checkin[]) => { const s = standing(review, own(c), D(d)); return [s.shown, s.due] }
    expect(on(8, [])).toEqual([true, false])
    expect(on(9, [])).toEqual([true, true])
    expect(on(9, [tick(D(8))])).toEqual([false, false])
    expect(on(10, [])).toEqual([false, false])
  })
})

describe('20 km a week in total', () => {
  const km: Measure = { unit: 'km', target: 20, levels: { min: 10, bonus: 30 }, per: 'total' }
  const run = habit({ rules: [rule({ kind: 'week', days: ALL, times: 1, anchor: 1 }, { from: D(2), measure: km })] })
  const ran = (d: number, n: number) => tick(D(d), 0, 'h', n)
  it('is complete with one run or two', () => {
    for (const c of [[ran(7, 20)], [ran(7, 10), ran(8, 10)]]) {
      expect(streak(run, own(c), D(9)).current).toBe(1)
      expect(last([run], c, D(8))).toBeGreaterThan(9)
      expect(standing(run, own(c), D(8)).progress).toEqual({ count: 20, of: 20, period: 'week' })
    }
  })
  it('does not hold back a day before the last chance', () => {
    expect(standing(run, own([]), D(4))).toMatchObject({ shown: true, due: false })
    expect(standing(run, own([]), D(8))).toMatchObject({ shown: true, due: true })
    expect(standing(run, own([ran(3, 20)]), D(4)).shown).toBe(false)
  })
  it('costs less when part of it was done', () => {
    const before = [ran(3, 30)], lost = (n: number) => last([run], [...before, ran(10, n)], D(16)) - last([run], [...before, ran(10, n)], D(14))
    expect(lost(5)).toBeGreaterThan(lost(1))
    expect(lost(10)).toBe(0)
  })
})

describe('other frequencies', () => {
  const thrice = habit({ rules: [rule({ kind: 'week', days: ALL, times: 3, anchor: 1 }, { from: D(2) })] })
  it('n times a week: due once every remaining day is needed, missed when the week ends', () => {
    expect([5, 6].map(d => standing(thrice, own([]), D(d)).due)).toEqual([false, true])
    expect(last([thrice], [tick(D(3))], D(8))).toBeCloseTo(10)
    expect(last([thrice], [tick(D(3))], D(9))).toBeCloseTo(10 * 0.9 * 0.9)
  })
  it('does not ask for days that were over before it began', () => {
    const late = habit({ rules: [rule({ kind: 'week', days: [1, 3, 5], times: 3, anchor: 1 }, { from: D(3) })] })
    expect(standing(late, own([]), D(4)).due).toBe(true)
    expect(streak(late, own([tick(D(4)), tick(D(6))]), D(9)).best).toBe(0)
    expect(last([late], [tick(D(4)), tick(D(6))], D(9))).toBeCloseTo(19)
  })
  it('dates of the month move to the last day in short months', () => {
    const e: Every = { kind: 'month', days: null, dates: [1, 31], times: 2 }
    expect(['2026-02-28', '2026-02-27', '2026-03-31', '2026-03-01'].map(d => isSlot(e, d))).toEqual([true, false, true, true])
  })
  it('every n days counts from the last time, and waits until it is done', () => {
    const h = habit({ rules: [rule({ kind: 'every', n: 7 })] }), c = [tick(D(1))]
    expect([7, 8, 12].map(d => standing(h, own(c), D(d)).shown)).toEqual([false, true, true])
    expect(streak(h, own([...c, tick(D(9)), tick(D(16))]), D(17))).toEqual({ current: 3, best: 3, unit: 'time' })
    expect(streak(h, own(c), D(12)).current).toBe(0)
  })
  it('steps over days that are not planned', () => {
    const h = habit({ rules: [rule({ kind: 'day', days: [1, 3] }, { from: D(2) })] })
    expect(streak(h, own([2, 4, 9].map(d => tick(D(d)))), D(10)).current).toBe(3)
  })
})

describe('amounts', () => {
  it('decides the level, and adds everything up', () => {
    expect([0, 5, 6, 12, 15].map(n => levelFor(sets, n))).toEqual([0, 0, 1, 2, 3])
    const h = habit({ rules: [rule(daily, { measure: sets })] }), c = [tick(D(1), 2, 'h', 12), tick(D(2), 0, 'h', 3.5)]
    expect(total(h, own(c))).toEqual({ n: 15.5, unit: 'sets' })
    expect(standing(h, own(c), D(2)).portion).toBeCloseTo(3.5 / 6)
  })
  it('an unfinished day keeps momentum level but ends a streak', () => {
    const c = [...tenDays, tick(D(11), 0, 'h', 3)]
    expect(last([habit()], c, D(12))).toBeCloseTo(last([habit()], tenDays, D(10)))
    expect(streak(habit(), own(c), D(12)).current).toBe(0)
  })
})

describe('links', () => {
  const d = data({ visions: [vision()], goals: [goal({ visionId: 'v' })], tasks: [task({ id: 'p', isProject: true, goalId: 'g', title: 'P' })] })
  it('passes colour, emoji and area down, until unlocked', () => {
    const seen = { icon: '🎬', color: '#112233', areaId: 'work' }
    expect(lookOf(d, habit({ goalId: 'g' }))).toEqual({ ...seen, source: 'Pages' })
    expect(lookOf(d, task({ projectId: 'p' }))).toEqual({ ...seen, source: 'P' })
    expect(lookOf(d, habit({ goalId: 'g', override: true, areaId: 'health', color: '#ff0000' }))).toMatchObject({ icon: '📖', color: '#ff0000', areaId: 'health' })
    expect(lookOf(d, habit({ color: '#ff0000', areaId: 'fun' }))).toMatchObject({ color: GREY, areaId: 'fun', source: null })
    expect(visionOf(d, task({ projectId: 'p' }))?.id).toBe('v')
    const bare = data({ goals: [goal()] })
    expect(lookOf(bare, habit({ goalId: 'g', areaId: 'learning' }))).toMatchObject({ icon: '📖', areaId: 'learning', color: GREY })
  })
})

describe('goals', () => {
  const reader = habit({ goalId: 'g', feeds: [{ goalId: 'g', from: D(3), to: null }], rules: [rule(daily, { measure: { ...sets, unit: 'pages' } })] })
  const c = [1, 3, 4].map(n => tick(D(n), 2, 'h', 20))
  it('is fed by habits from the day they were connected', () => {
    const d = data({ goals: [goal()], habits: [reader], checkins: c })
    expect(goalState(d, goal(), D(5)).value).toBe(40)
    expect(goalState({ ...d, goalLogs: [log(D(4), 100, 40)] }, goal(), D(5)).value).toBe(100)
    expect(goalState({ ...d, goalLogs: [log(D(4), 100, 40)], checkins: [...c, tick(D(5), 2, 'h', 7)] }, goal(), D(5)).value).toBe(107)
  })
  it('keeps what was counted when the habit stops or is deleted', () => {
    const stopped = { ...reader, feeds: setFeed(reader.feeds, null, D(5)) }
    expect(fedBy(data({ pastHabits: [stopped], checkins: [...c, tick(D(6), 2, 'h', 20)] }), 'g', D(9))).toBe(40)
    expect(setFeed(stopped.feeds, 'g', D(5))).toEqual(reader.feeds)
    expect(setFeed(reader.feeds, 'other', D(5))).toEqual([{ goalId: 'g', from: D(3), to: D(5) }, { goalId: 'other', from: D(5), to: null }])
  })
  it('compares progress with the time that has passed', () => {
    const at = (value: number, day: string, g = goal()) => goalState(data({ goalLogs: [log('2026-04-01', value)] }), g, day)
    expect(at(300, '2026-04-20')).toMatchObject({ value: 300, status: 'behind', daysLeft: 50, perWeek: 98 })
    expect([at(500, '2026-04-20'), at(500, '2026-07-01'), at(1000, '2026-07-01')].map(s => s.status)).toEqual(['on track', 'late', 'reached'])
    expect(at(1200, '2026-07-01', goal({ doneDay: '2026-06-01', doneValue: 1000 }))).toMatchObject({ status: 'done', value: 1000 })
  })
})

describe('tasks', () => {
  it('moves unfinished ones along and remembers the days they were left open', () => {
    const late = task({ day: D(3), start: 600 })
    expect(placed(late, D(5))).toEqual({ day: D(5), start: null, late: true })
    const done = { ...late, ...toggled(late, D(5)) }
    expect(done).toMatchObject({ doneDay: D(5), day: D(5), start: null, missed: [{ from: D(3), to: D(4) }] })
    expect([3, 4, 5].map(d => daySummary(data({ tasks: [done] }), D(d), D(6)).tasks)).toEqual([{ value: 0, done: 0, total: 1 }, { value: 0, done: 0, total: 1 }, { value: 1, done: 1, total: 1 }])
    expect(replan(late, { day: D(9) }, D(5)).missed).toHaveLength(1)
    expect(replan(late, { priority: 2 }, D(5))).toEqual({ priority: 2 })
  })
  it('keeps loose week tasks in their week, whatever day weeks start on', () => {
    const t = task({ day: D(2), span: 'week' })
    expect(placed(t, D(5))).toMatchObject({ day: D(2), late: false })
    expect(placed(t, D(11))).toMatchObject({ day: D(9), late: true })
    setCalendar(0, true)
    expect(placed(t, D(5))).toMatchObject({ day: D(1), late: false })
  })
  it('lists overdue ones first, then by time or by priority', () => {
    const list = [task({ id: 'done', day: D(5), doneDay: D(5) }), task({ id: 'high', day: D(5), priority: 3 }), task({ id: 'nine', day: D(5), start: 540 }), task({ id: 'late', day: D(4) }), task({ id: 'project', day: D(5), isProject: true })]
    expect(tasksOn(list, D(5), D(5)).map(t => t.id)).toEqual(['late', 'nine', 'high', 'done'])
    expect(tasksOn(list, D(5), D(5), 'priority').map(t => t.id)).toEqual(['late', 'high', 'nine', 'done'])
  })
  it('leaves items of a standing list out of the day unless they have a date', () => {
    const milk = task({ projectId: 'shop' })
    expect(tasksOn([{ ...milk, ...toggled(milk, D(5), true) }], D(5), D(5))).toEqual([])
    expect(tasksOn([{ ...milk, ...toggled(milk, D(5)) }], D(5), D(5))).toHaveLength(1)
  })
  it('puts overlapping entries side by side', () => {
    const c = columns([{ id: 'a', start: 540, minutes: 60 }, { id: 'b', start: 570, minutes: 60 }, { id: 'c', start: 600, minutes: 30 }, { id: 'd', start: 700, minutes: 30 }])
    expect([...c]).toEqual([['a', { col: 0, cols: 2 }], ['b', { col: 1, cols: 2 }], ['c', { col: 0, cols: 2 }], ['d', { col: 0, cols: 1 }]])
  })
})

describe('the day', () => {
  it('is complete with its musts and tasks. Nice-tos are extras', () => {
    const nice = habit({ id: 'n', rules: [rule(daily, { must: false })] }), lifts = habit({ id: 'w', rules: [rule(daily, { measure: sets })] })
    const d = data({ habits: [habit(), nice, lifts], checkins: [tick(D(10)), tick(D(10), 0, 'w', 3)], tasks: [task({ day: D(10) })] })
    expect(daySummary(d, D(10), D(10))).toMatchObject({ habits: { value: 1.5, done: 1, total: 2 }, all: { value: 1.5, done: 1, total: 3 }, leveled: { total: 1, target: 0, bonus: 0 }, extras: 0 })
    expect(daySummary({ ...d, checkins: [...d.checkins, tick(D(10), 2, 'n')] }, D(10), D(10))).toMatchObject({ all: { total: 3 }, extras: 1 })
  })
  it('a part of a weekly total does not pull an earlier day down', () => {
    const km = habit({ rules: [rule({ kind: 'week', days: ALL, times: 1, anchor: 1 }, { from: D(2), measure: { unit: 'km', target: 20, levels: null, per: 'total' } })] })
    const d = data({ habits: [km], checkins: [tick(D(4), 0, 'h', 10), tick(D(5), 0, 'h', 10)] })
    expect([4, 5].map(n => daySummary(d, D(n), D(6)).all)).toEqual([{ value: 0, done: 0, total: 0 }, { value: 1, done: 1, total: 1 }])
    expect([...activity(d).values()]).toEqual([1, 1])
  })
  it('scores areas, where nice-tos can only add', () => {
    const score = (...h: Habit[]) => areaScores(data({ habits: h, checkins: [...tenDays, ...range(D(1), D(10)).map(d => tick(d, 2, 'n'))] }), D(21))[0].score
    const nice = habit({ id: 'n', areaId: 'health', rules: [rule(daily, { must: false })] })
    expect(score(habit({ areaId: 'health' }))).toBe(50)
    expect(score(habit({ areaId: 'health' }), nice)).toBe(55)
    expect(score(nice)).toBe(25)
    expect(habitRate(habit({ createdDay: D(21) }), own([]), D(21))).toBeNull()
  })
  it('puts late things first in what needs attention', () => {
    const a = attention(data({
      tasks: [task({ id: 'hi', priority: 3 }), task({ id: 'late', day: D(8) }), task({ id: 'p', isProject: true, day: D(12) }), task({ id: 'shop', isProject: true, persistent: true, day: D(1) })],
      goals: [goal({ due: D(20) })],
    }), D(10))
    expect(a.map(x => [x.id, x.why])).toEqual([['late', 'Overdue since Sunday'], ['p', 'Due Thursday'], ['g', 'Behind pace'], ['hi', 'High priority, no day yet']])
  })
})

it('merging keeps the latest edit', () => {
  const r = (id: string, updatedAt: number) => ({ id, updatedAt, deleted: false })
  expect(newer([r('a', 5), r('b', 5)], [r('a', 4), r('b', 6), r('c', 1)]).map(x => x.id)).toEqual(['b', 'c'])
})

describe('backup', () => {
  const file = (version: number, d: object) => JSON.stringify({ app: 'yagmi', version, ...d })
  const full = () => ({ areas: DEFAULT_AREAS, visions: [vision()], habits: [habit()], checkins: [tick(D(1))], tasks: [task()], goals: [goal()], goalLogs: [log(D(2), 5)], images: [{ id: 'i', data: 'data:image/png;base64,AAAA', ...stamp }], profile: [] as object[] })
  it('reads its own format', () => expect(parseBackup(file(4, full())).tables).toEqual(full()))
  it('reads backups from the first version', () => {
    const { tables: b } = parseBackup(file(1, {
      habits: [{ id: 'h', name: 'Read', color: 0, days: [1, 2], createdDay: D(1), dreamId: null, updatedAt: 1, deleted: false }],
      checkins: [{ id: `h:${D(1)}`, habitId: 'h', day: D(1), updatedAt: 1, deleted: false }], tasks: [],
    }))
    expect(b.habits).toEqual([habit({ icon: '', color: COLORS[0], rules: [rule({ kind: 'day', days: [1, 2] })] })])
    expect(b.checkins).toEqual([tick(D(1))])
  })
  it('turns dreams into visions and keeps momentum exactly as it was', () => {
    const old = { id: 'h', name: 'Read', icon: '', color: 1, areaId: 'health', order: 0, createdDay: D(1), schedule: { kind: 'days', days: ALL }, measure: { unit: 'sets', target: 12, levels: { min: 6, bonus: 15 } }, updatedAt: 1, deleted: false }
    const g = (id: string, dream: string, areaId: string | null) => ({ id, name: id, areaId, unit: '€', from: 0, target: 10, createdDay: D(1), due: D(30), dream, updatedAt: 3, deleted: false })
    const { tables: b } = parseBackup(file(3, {
      areas: DEFAULT_AREAS, habits: [old], checkins: tenDays, goals: [g('a', 'Freedom', 'work'), g('b', 'freedom ', 'work'), g('c', 'Sea', 'fun'), g('d', '', null)], goalLogs: [{ id: 'l', goalId: 'a', day: D(2), value: 4, updatedAt: 1, deleted: false }],
      tasks: [{ id: 't', title: 'x', createdAt: 1, areaId: 'fun', priority: 0, day: null, span: 'day', start: null, minutes: 60, doneDay: null, isProject: false, projectId: null, goalId: 'a', updatedAt: 1, deleted: false }],
    }))
    const d = data({ visions: b.visions as Vision[], goals: b.goals as Goal[] }), h = b.habits[0] as Habit
    expect(d.visions.map(v => [v.name, v.areaId])).toEqual([['Freedom', 'work'], ['Sea', 'fun']])
    expect(d.goals.map(x => visionOf(d, x)?.name)).toEqual(['Freedom', 'Freedom', 'Sea', undefined])
    expect(lookOf(d, b.tasks[0] as Task)).toMatchObject({ areaId: 'fun', color: COLORS[0] })
    expect([h.rules[0].must, h.rules[0].measure?.per]).toEqual([true, 'time'])
    expect(last([h], tenDays, D(12))).toBeCloseTo(last([habit()], tenDays, D(12)))
  })
  it('refuses anything else, without half reading it', () => {
    const f = full()
    for (const t of ['nope', '{}', 'null', file(1, { habits: [{}], checkins: [], tasks: [] }), file(4, { ...f, goals: [{ id: 'g', ...stamp }] }), file(4, { ...f, visions: [vision({ color: 'red;background:url(x)' })] }), file(4, { ...f, images: [{ id: 'i', data: 'https://example.com/x.png', ...stamp }] })])
      expect(() => parseBackup(t)).toThrow('not a YAGMI backup')
    expect(() => parseBackup(file(9, {}))).toThrow('newer version')
  })
})
