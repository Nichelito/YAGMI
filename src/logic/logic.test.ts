import { afterEach, describe, expect, it } from 'vitest'
import {
  activity, addDays, anchorFor, areaScores, attention, clock, columns, dateSpan, daySummary, DEFAULT_AREAS, fedBy, fireDays, goalState, GREY, habitRate, isSlot, levelFor, longDate, lookOf,
  momentum, nameDay, newer, ownOf, parseBackup, parseTime, readable, placed, quarterFrom, range, replan, ruleOn, setCalendar, setFeed, standing, streak, tasksOn, toggled, total, trendOf, visionOf, weekNumber, weekOf, withRule,
  chooseFrog, feedsNow, firstUp, isFrog, groupChange, unlinked, relinked, conditions, frogDone, frogOf, goalSeries, grouped, matches, nextStage, openUnder, PLAIN, READY, readQuery, sorted, valuesOf,
  ANALOG, arranged, BUILT_IN, canComplete, copyOf, draftOf, isBlank, isComplete, journalFiles, noteFiles, noteLines, openFields, ownerOf, placeOf, plainText, quotes, SCORE, scoreEmojis, scores, smooth, templatesFrom, VERSION, WINS,
  type Checkin, type Condition, type Data, type Entry, type Every, type Goal, type GoalLog, type Habit, type Level, type Measure, type Rule, type Task, type Vision,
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
  doneDay: null, isProject: false, persistent: false, projectId: null, frog: null, missed: [], pending: null, waited: [], ...stamp, ...over,
})
const vision = (over: Partial<Vision> = {}): Vision => ({ id: 'v', name: 'Actor', text: '', image: null, icon: '🎬', color: '#112233', areaId: 'work', order: 0, createdDay: '2026-03-01', doneDay: null, ...stamp, ...over })
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g', name: 'Pages', visionId: null, override: false, icon: '', color: '', areaId: null, unit: 'pages', from: 0, target: 1000, createdDay: '2026-03-01', due: '2026-06-09', doneDay: null, doneValue: null, stages: [], ...stamp, ...over,
})
const log = (day: string, value: number, fed = 0): GoalLog => ({ id: `g:${day}`, goalId: 'g', day, value, fed, ...stamp })
const data = (over: Partial<Data> = {}): Data => ({ areas: DEFAULT_AREAS, visions: [], habits: [], pastHabits: [], checkins: [], tasks: [], goals: [], goalLogs: [], profile: null, notes: [], templates: [], entries: [], entryTrash: [], holidays: [], clock: null, routines: [], groups: [], timeLogs: [], ...over })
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
  it('passes colour and area down until unlocked, and leaves the emoji alone', () => {
    const seen = { color: '#112233', areaId: 'work' }
    expect(lookOf(d, habit({ goalId: 'g' }))).toEqual({ ...seen, icon: '📖', source: 'Pages', sourceIcon: '🎯' })
    expect(lookOf(d, task({ projectId: 'p' }))).toEqual({ ...seen, icon: '', source: 'P', sourceIcon: '' })
    expect(lookOf(d, habit({ goalId: 'g', override: true, areaId: 'health', color: '#ff0000' }))).toMatchObject({ icon: '📖', color: '#ff0000', areaId: 'health' })
    expect(lookOf(d, habit({ color: '#ff0000', areaId: 'fun' }))).toMatchObject({ color: '#ff0000', areaId: 'fun', source: null })
    expect(lookOf(d, habit())).toMatchObject({ color: GREY })
    expect(visionOf(d, task({ projectId: 'p' }))?.id).toBe('v')
    expect(lookOf(data({ goals: [goal()] }), habit({ goalId: 'g', areaId: 'learning' }))).toMatchObject({ icon: '📖', areaId: 'learning', color: GREY })
  })
  it('keeps colour and area when a link ends, and keeps counting only in the same unit', () => {
    const feeds = [{ goalId: 'g', from: D(1), to: null }], h = habit({ goalId: 'g', feeds }), all = { ...d, goals: [...d.goals, goal({ id: 'km', unit: 'km' })] }
    expect(unlinked(all, h, D(5))).toEqual({ visionId: null, goalId: null, override: false, color: '#112233', areaId: 'work', feeds: [{ goalId: 'g', from: D(1), to: D(5) }] })
    const amount = { ...habit({ goalId: 'g', feeds }), rules: [{ ...h.rules[0], measure: { unit: 'pages', target: 5, levels: null, per: 'time' as const } }] }
    expect(feedsNow(relinked(all, h, { goalId: 'km', visionId: null }, D(5)) as Habit, 'km')).toBe(true)
    expect(feedsNow(relinked(all, amount, { goalId: 'km', visionId: null }, D(5)) as Habit, 'km')).toBe(false)
  })
  it('finds what is still open under a goal or a vision', () => {
    const all = data({ visions: [vision()], goals: [goal({ visionId: 'v' })], habits: [habit({ goalId: 'g' }), habit({ id: 'x', visionId: 'v' })], tasks: [task({ goalId: 'g' }), task({ id: 'u', goalId: 'g', doneDay: D(1) }), task({ id: 's', projectId: 't' })] })
    const ids = (o: ReturnType<typeof openUnder>) => [o.goals, o.habits, o.tasks].map(l => l.map(x => x.id))
    expect(ids(openUnder(all, { goalId: 'g' }))).toEqual([[], ['h'], ['t']])
    expect(ids(openUnder(all, { visionId: 'v' }))).toEqual([['g'], ['x'], []])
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

describe('stages of a goal', () => {
  it('goes further without losing what was reached', () => {
    const g = { ...goal(), ...nextStage(goal(), 1010, '2026-04-10'), target: 2000, due: '2026-12-31' }
    expect(g).toMatchObject({ from: 1010, createdDay: '2026-04-10', stages: [{ from: 0, start: D(1), target: 1000, value: 1010, day: '2026-04-10' }] })
    const d = data({ goals: [g], goalLogs: [log(D(20), 400), log('2026-04-10', 1010), log('2026-04-20', 1307)] })
    expect(goalState(d, g, '2026-04-20')).toMatchObject({ value: 1307, portion: 0.3 })
    expect(goalSeries(d, g, '2026-04-25')).toEqual([[D(1), 0], [D(20), 400], ['2026-04-10', 1010], ['2026-04-20', 1307], ['2026-04-25', 1307]].map(([day, value]) => ({ day, value })))
  })
  it('draws what habits added', () => {
    const h = habit({ goalId: 'g', feeds: [{ goalId: 'g', from: D(3), to: null }] })
    expect(goalSeries(data({ goals: [goal()], habits: [h], checkins: [2, 3, 5].map(n => tick(D(n))), goalLogs: [log(D(4), 10, 1)] }), goal(), D(5)).map(p => p.value)).toEqual([0, 1, 10, 11])
  })
})

describe('the frog', () => {
  const T = D(10), on = (id: string, day: string, frog: string | null, over: Partial<Task> = {}) => task({ id, day, frog, ...over })
  it('moves along until it is done, unless a new one was chosen', () => {
    expect(frogOf([on('a', D(8), D(8))], T, T)?.id).toBe('a')
    expect(frogOf([on('a', D(8), D(8)), on('b', T, T)], T, T)?.id).toBe('b')
    expect(frogOf([on('a', D(8), D(8)), on('b', D(9), D(9), { doneDay: D(9) })], T, T)).toBeNull()
    expect(frogOf([on('a', D(11), D(11))], T, T)).toBeNull()
    expect(frogOf([on('a', D(11), D(11))], D(11), T)?.id).toBe('a')
  })
  it('goes from one task to another, or back', () => {
    const list = [on('a', D(8), D(8)), on('b', T, T), on('done', T, T, { doneDay: T }), on('later', D(12), D(12))]
    expect(chooseFrog(list, T, 'a', T)).toEqual([{ id: 'b', frog: null }, { id: 'a', frog: T }])
    expect(chooseFrog(list, T, null, T).map(c => c.id)).toEqual(['a', 'b'])
    expect(isFrog(list, list[1], T)).toBe(true)
    expect([list[0], list[2], list[3]].map(t => isFrog(list, t, T))).toEqual([false, true, true])
  })
  it('is always first, before overdue tasks', () => {
    const list = [on('late', D(8), null, { priority: 3 }), on('high', T, null, { priority: 3 }), on('frog', T, T)]
    for (const sort of ['due', 'priority'] as const) expect(tasksOn(list, T, T, sort).map(t => t.id)).toEqual(['frog', 'late', 'high'])
  })
  it('stays with its day when the task is planned for another one', () => {
    expect(replan(on('a', T, T), { day: D(12) }, T).frog).toBeNull()
    expect('frog' in replan(on('a', D(8), D(8)), { day: T }, T)).toBe(false)
    expect('frog' in replan(on('a', T, T), { priority: 2 }, T)).toBe(false)
  })
  it('counts on the day it was done, and leaves room for another', () => {
    const a = on('a', D(8), D(8)), done = { ...a, ...toggled(a, T, false, true) }
    expect(frogDone(done, T)).toBe(true)
    expect(frogOf([done, on('b', T, null)], T, T)).toBeNull()
    expect(frogOf([done, on('b', T, T)], T, T)?.id).toBe('b')
  })
})

describe('lists', () => {
  const T = D(10), d = data({
    visions: [vision(), vision({ id: 'old', name: 'Done', doneDay: D(1) })], goals: [goal({ visionId: 'v' }), goal({ id: 'g2', name: 'Km', doneDay: D(2) })],
    tasks: [task({ id: 'a', title: 'B', day: D(8), areaId: 'health' }), task({ id: 'b', title: 'a', day: T, priority: 3, goalId: 'g' }), task({ id: 'c', title: 'C', areaId: 'fun', priority: 1 }), task({ id: 'd', title: 'D', day: D(12), start: 60, priority: 3 })],
  })
  const c = (field: string, ...values: string[]): Condition => ({ field, not: false, values }), ids = (l: { id: string }[]) => l.map(x => x.id)
  const find = (...where: Condition[][]) => ids(d.tasks.filter(t => matches('tasks', t, { where, sort: [], group: null }, d, T)))
  it('filters with and, or, any of and none of', () => {
    expect(find()).toEqual(['a', 'b', 'c', 'd'])
    expect(find([c('area', 'health', 'fun')])).toEqual(['a', 'c'])
    expect(find([c('priority', '3'), c('goal', 'g')])).toEqual(['b'])
    expect(find([c('due', 'overdue')], [c('priority', '3')])).toEqual(['a', 'b', 'd'])
    expect(find([{ ...c('area', 'health', 'fun'), not: true }])).toEqual(['b', 'd'])
    expect(find([c('area')], [c('priority', '1')])).toEqual(['c'])
    expect(conditions({ where: [[c('area'), c('due', '')], []], sort: [], group: null })).toBe(1)
  })
  it('sorts by several layers, with empty values last either way', () => {
    const by = (...sort: [string, boolean][]) => ids(sorted('tasks', d.tasks, sort.map(([field, down]) => ({ field, down })), d, T))
    expect(by(['priority', false], ['due', true])).toEqual(['d', 'b', 'c', 'a'])
    expect(by(['due', false])).toEqual(['a', 'b', 'd', 'c'])
    expect(by(['due', true])).toEqual(['d', 'b', 'a', 'c'])
    expect(by(['name', false])).toEqual(['b', 'a', 'c', 'd'])
  })
  it('groups in a fixed order', () =>
    expect(grouped('tasks', d.tasks, 'due', d, T).filter(g => g.items.length).map(g => [g.name, ...ids(g.items)])).toEqual([['Overdue', 'a'], ['Today', 'b'], ['Next 7 days', 'd'], ['No date', 'c']]))
  it('offers active goals and visions only, unless a completed one is already chosen', () => {
    expect(valuesOf('tasks', 'goal', d, T).map(v => v.id)).toEqual(['g', ''])
    expect(valuesOf('tasks', 'goal', d, T, ['g2']).map(v => v.id)).toEqual(['g', 'g2', ''])
    expect(valuesOf('habits', 'vision', d, T).map(v => v.id)).toEqual(['v', ''])
  })
  it('changes what a group stands for when something is dragged there', () => {
    const [a, b] = d.tasks, to = (t: Task, by: string, v: string) => groupChange('tasks', t, by, v, d, T)
    expect(to(a, 'priority', '2')).toEqual({ priority: 2 })
    expect(to(a, 'due', 'tomorrow')).toEqual({ day: D(11), span: 'day' })
    expect(to(a, 'due', 'overdue')).toBeNull()
    expect(to(a, 'area', 'fun')).toEqual({ areaId: 'fun' })
    expect(to(b, 'area', 'fun')).toMatchObject({ override: true, areaId: 'fun' })
    expect(to({ ...a, projectId: 'p' }, 'goal', 'g')).toBeNull()
  })
  it('has ready-made views that work, and reads damaged ones safely', () => {
    for (const kind of ['tasks', 'projects', 'goals', 'habits'] as const) for (const v of READY[kind]) expect(readQuery(kind, v)).toEqual({ where: v.where, sort: v.sort, group: v.group })
    expect(readQuery('tasks', { where: 'x' })).toBe(PLAIN.tasks)
    expect(readQuery('tasks', { where: [[{ field: 'constructor', values: [] }]], sort: [{ field: 'nope' }], group: 'x' })).toEqual({ where: [[]], sort: [], group: null })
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

const entry = (over: Partial<Entry> = {}): Entry => ({ ...draftOf(BUILT_IN[0], D(5), 1), answers: { score: 4 }, done: true, ...over })
const of = (id: string) => BUILT_IN.find(t => t.id === id)!
describe('journal', () => {
  it('lets an entry be completed once its mandatory fields are filled', () => {
    const e = draftOf(of('scan'), D(5), 1)
    expect([isBlank(e), canComplete(e), e.questions.map(q => openFields(q, e).length)]).toEqual([true, false, [0, 1, 1, 1, 1, 1, 1]])
    const answers = Object.fromEntries(e.questions.slice(1).flatMap(q => q.fields.map(f => [f.id, f.kind === 'number' ? 8 : 'x'])))
    expect([canComplete({ ...e, answers }), isComplete({ ...e, answers }), isComplete({ ...e, answers, done: true }), isComplete({ ...e, answers: { ...answers, q2a: ' ' }, done: true })]).toEqual([true, false, true, false])
    // Wins needs one, and paper needs nothing.
    expect([canComplete({ ...draftOf(of(WINS), D(5), 1), answers: { win1: 'a' } }), isComplete({ ...draftOf(of(ANALOG), D(5), 1), done: true })]).toEqual([true, true])
  })
  it('keeps the templates it relies on, hides the others, and shows one’s own after them', () => {
    const mine = { ...of('free'), id: 'mine', name: 'Mine', createdAt: 5, order: 20, updatedAt: 5 }
    const all = templatesFrom([{ ...of(SCORE), icon: '🔥', questions: [], deleted: true, updatedAt: 9 }, { ...of('dream'), hidden: true, name: 'Night' }, mine, { ...mine, id: 'gone', deleted: true }])
    expect(all.map(t => t.id)).toEqual([...BUILT_IN.map(t => t.id), 'mine'])
    expect([all[0].icon, all[0].questions, all.find(t => t.id === 'dream')]).toMatchObject(['🔥', of(SCORE).questions, { hidden: true, name: 'Night' }])
    expect(new Set(BUILT_IN.map(t => t.name)).size).toBe(BUILT_IN.length)
  })
  it('brings back earlier sentences, from complete entries only', () => {
    const win = (day: string, answers: Entry['answers'], done = true) => ({ ...draftOf(of(WINS), day, 1), answers, done })
    const d = data({ entries: [win(D(1), { win1: 'I did it', win3: ' And\nmore ' }), win(D(2), { win2: 'not the first' }), win(D(3), { win1: 'open' }, false), win(D(9), { win1: 'today' })] })
    const seen = new Set(Array.from({ length: 200 }, (_, i) => quotes(d, D(9), i)).flatMap(q => q.map(x => `${x.day} ${x.text}`)))
    expect([...seen].sort()).toEqual([`${D(1)} And more`, `${D(1)} I did it`])
    expect(quotes(d, D(9), 7)).toEqual(quotes(d, D(9), 7))
  })
  it('gives every day five faces, and draws a line that skips days without a score', () => {
    expect([scoreEmojis(D(1)).length, scoreEmojis('2020-01-01').length, scoreEmojis(D(1)) === scoreEmojis(D(8)), scoreEmojis(D(1)) === scoreEmojis(D(2))]).toEqual([5, 5, true, false])
    expect([...scores(data({ entries: [entry(), entry({ id: 'x', day: D(6), answers: { why: 'no' } }), entry({ id: 'y', day: D(7), answers: { score: 2 }, done: false })] }))]).toEqual([[D(5), 4], [D(7), 2]])
    const line = smooth([{ at: 2, value: 1 }, { at: 20, value: 5 }], 0, 90)
    expect([line.length, line[0].at, line.at(-1)!.at, line[9].value, line.every((p, i) => !i || p.value >= line[i - 1].value)]).toEqual([19, 2, 20, expect.closeTo(3, 5), true])
    expect(smooth([{ at: 2, value: 1 }], 0, 90)).toEqual([])
  })
  it('makes files any program can read, one name each', () => {
    const files = journalFiles([entry(), entry({ id: '2', name: 'a/b: "c"', answers: {}, done: false }), entry({ id: '3', name: 'Ab "C"', createdAt: 2 })])
    expect(Object.keys(files)).toEqual(['20260305-DayScore.md', '20260305-AbC.md', '20260305-AbC 2.md'])
    expect(files['20260305-DayScore.md']).toContain('# 📆 Day Score\n\nThursday, March 5 2026\n\n## On a scale of 1 to 5, how would you score your day?\n\n> In a few words')
    expect([files['20260305-DayScore.md'].includes('\n\n4 / 5\n'), files['20260305-AbC.md'].includes('(incomplete)')]).toEqual([true, true])
    const note = (text: string, createdAt: number) => ({ id: text, text, pinned: false, createdAt, editedAt: 1, link: null, archived: null, trashed: null, ...stamp })
    expect(noteFiles([{ note: note('Ideas\n- **one**', 1), archived: false, on: '' }, { note: note('ideas', 2), archived: false, on: '' }, { note: note('../x', 3), archived: true, on: 'On the goal “Pages”' }]))
      .toEqual({ 'Ideas.md': '# Ideas\n\n- **one**\n', 'ideas 2.md': '# ideas\n\n\n', 'Archive/x.md': '# ../x\n\n_On the goal “Pages”_\n\n\n' })
  })
  it('leaves the trash out of the files, and puts the archive in a folder', () => expect(Object.keys(journalFiles([entry(), entry({ id: '2', day: D(6), archived: true }), entry({ id: '3', day: D(7), trashed: 5 })]))).toEqual(['20260305-DayScore.md', 'Archive/20260306-DayScore.md']))
  it('hides any type, deletes only those the app can do without, and keeps an order of one’s own', () => {
    const all = templatesFrom([{ ...of(WINS), hidden: true }, { ...of(SCORE), deleted: true }, { ...of('scan'), deleted: true }])
    expect([all.find(t => t.id === WINS)!.hidden, all.some(t => t.id === SCORE), all.some(t => t.id === 'scan')]).toEqual([true, true, false])
    expect(arranged(all, ['dream', WINS, 'gone']).slice(0, 3).map(t => t.id)).toEqual(['dream', WINS, SCORE])
    expect(copyOf(of('scis'), 'new', 9)).toMatchObject({ id: 'new', name: '', icon: '📓', color: of('scis').color, subtitle: of('scis').subtitle, questions: of('scis').questions, createdAt: 9 })
  })
  it('filters, sorts and groups by the day an entry is about', () => {
    const all = [entry({ id: 'a', day: D(5), createdAt: 9 }), entry({ id: 'b', day: D(9), done: false }), entry({ id: 'c', day: '2026-01-02', templateId: 'gone', name: 'Old one' })], d = data({ entries: all, templates: templatesFrom([]) })
    expect(sorted('journal', all, PLAIN.journal.sort, d, D(9)).map(e => e.id)).toEqual(['b', 'a', 'c'])
    expect(all.filter(e => matches('journal', e, { where: [[{ field: 'status', not: false, values: ['incomplete'] }]], sort: [], group: null }, d, D(9))).map(e => e.id)).toEqual(['b'])
    expect(grouped('journal', all, 'type', d, D(9)).filter(g => g.items.length).map(g => [g.name, g.items.length])).toEqual([['Day Score', 2], ['Old one', 1]])
    expect(grouped('journal', all, 'month', d, D(9)).map(g => g.items.length)).toEqual([2, 1])
  })
})
describe('notes', () => {
  it('follow what they belong to into the archive, unless moved by hand', () => {
    const n = (over: object) => ({ id: 'n', text: 'x', pinned: false, createdAt: 1, editedAt: 1, link: { table: 'tasks' as const, id: 't' }, archived: null, trashed: null, ...stamp, ...over })
    const where = (d: Data, over: object = {}) => { const note = n(over); return placeOf(note, ownerOf(d, note.link)) }
    const open = data({ tasks: [task()] }), closed = data({ tasks: [task({ doneDay: D(1) })] })
    expect([where(open), where(closed), where(closed, { archived: false }), where(open, { archived: true }), where(closed, { trashed: 5 })]).toEqual(['notes', 'archive', 'notes', 'archive', 'trash'])
    expect([where(data({ pastHabits: [habit({ deleted: true, endDay: D(2) })] }), { link: { table: 'habits', id: 'h' } }), where(data({ goals: [goal({ doneDay: D(2) })] }), { link: { table: 'goals', id: 'g' } }), where(data({ visions: [vision({ doneDay: D(2) })] }), { link: { table: 'visions', id: 'v' } })]).toEqual(['archive', 'archive', 'archive'])
  })
  it('show their words without the signs of formatting', () => {
    expect(plainText('## Big\n\n**bold** and *soft* [site](https://a.b)\n- [ ] milk\n- [x] eggs\n- plain\n5 * 3 * 2 snake_case_name 1 \\* 2 &lt;b&gt;')).toBe('Big\n\nbold and soft site\n☐ milk\n☑ eggs\n• plain\n5 * 3 * 2 snake_case_name 1 * 2 <b>')
    expect(noteLines('\nTitle\n\n- one\n- two')).toEqual({ title: 'Title', more: '• one • two' })
  })
})

describe('backup', () => {
  const file = (version: number, d: object) => JSON.stringify({ app: 'yagmi', version, ...d })
  const full = () => ({ areas: DEFAULT_AREAS, visions: [vision()], habits: [habit()], checkins: [tick(D(1))], tasks: [task()], goals: [goal()], goalLogs: [log(D(2), 5)], images: [{ id: 'i', data: 'data:image/png;base64,AAAA', ...stamp }], profile: [] as object[], notes: [{ id: 'n', text: 'Hi\nthere', pinned: true, createdAt: 1, editedAt: 2, link: { table: 'habits', id: 'h' }, archived: null, trashed: null, ...stamp }], templates: BUILT_IN.slice(0, 1), entries: [entry()], ...fresh() })
  /** What came with version 8. */
  const fresh = () => ({ holidays: [] as object[], clock: [] as object[], routines: [] as object[], groups: [] as object[], timeLogs: [] as object[], sounds: [] as object[] })
  it('reads its own format', () => expect(parseBackup(file(VERSION, full())).tables).toEqual(full()))
  it('reads a backup from before the journal', () => {
    const { templates: _, entries: __, notes, ...before } = full(), old = notes.map(({ archived: _, trashed: __, ...n }) => n)
    expect(parseBackup(file(5, { ...before, notes: old })).tables).toEqual({ ...full(), templates: [], entries: [] })
  })
  it('reads a backup from before the journal had an archive, and turns the star into a calendar', () => {
    const { entries, templates, ...rest } = full(), old = entries.map(({ archived: _, trashed: __, ...e }) => e), star = [{ ...templates[0], icon: '⭐' }, { ...templates[0], id: 'mine', icon: '⭐' }]
    const { tables } = parseBackup(file(6, { ...rest, entries: old, templates: star }))
    expect([tables.entries, tables.templates.map(t => (t as unknown as { icon: string }).icon)]).toEqual([entries, ['📆', '⭐']])
  })
  it('reads a backup from before the timers, and nothing was pending then', () => {
    const { holidays: _, clock: _c, routines: _r, groups: _g, timeLogs: _l, sounds: _s, tasks, ...rest } = full(), old = tasks.map(({ pending: _, waited: _w, ...t }) => t)
    expect(parseBackup(file(7, { ...rest, tasks: old })).tables).toEqual(full())
  })
  it('puts the soonest due first, then the most important, then the first added', () => {
    const t = (id: string, x: object) => ({ ...task(), id, day: null, priority: 0, doneDay: null, start: null, ...x }) as Task
    const all = [t('plain', { createdAt: 1 }), t('high', { priority: 3, createdAt: 9 }), t('later', { day: '2026-03-20', priority: 3 }), t('today', { day: '2026-03-10' }), t('today at nine', { day: '2026-03-10', start: 540 }), t('late', { day: '2026-03-01' }), t('second', { createdAt: 2 })]
    expect(firstUp(all, '2026-03-10').map(x => x.id)).toEqual(['late', 'today at nine', 'today', 'later', 'high', 'plain', 'second'])
  })
  it('says so when a backup is too old to be read', () => expect(() => parseBackup(file(4, full()))).toThrow('early test version'))
  it('tells entries it can work with from broken ones', () => {
    const f = full()
    expect((['areas', 'visions', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs', 'images', 'notes', 'templates', 'entries'] as const).map(t => readable(t, f[t][0]))).toEqual(Array(11).fill(true))
    expect(BUILT_IN.every(t => readable('templates', t))).toBe(true)
    const { stages: _, ...goalBefore } = goal()
    expect([readable('goals', goalBefore), readable('habits', { ...habit(), rules: [] }), readable('tasks', null), readable('tasks', { ...task(), day: '2026-02-30' })]).toEqual([false, false, false, false])
  })
  it('refuses anything else, without half reading it', () => {
    const f = full()
    for (const t of ['nope', '{}', 'null', file(5, { habits: [{}], checkins: [], tasks: [] }), file(5, { ...f, goals: [{ id: 'g', ...stamp }] }), file(5, { ...f, visions: [vision({ color: 'red;background:url(x)' })] }), file(5, { ...f, images: [{ id: 'i', data: 'https://example.com/x.png', ...stamp }] })])
      expect(() => parseBackup(t)).toThrow('not a YAGMI backup')
    expect(() => parseBackup(file(9, {}))).toThrow('newer version')
  })
})
