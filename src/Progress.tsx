import { useState, type PointerEvent } from 'react'
import { setCheckin } from './db'
import { playDone, playUndo } from './feedback'
import { activity, addDays, areaCounts, momentum, range, streak, toDate, weekday, type Data, type Level } from './logic'
import { LEVEL_NAMES } from './HabitBoard'

const fmt = (day: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => toDate(day).toLocaleDateString('en', o)

function MomentumChart({ points }: { points: { day: string; value: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 640, H = 200, L = 34, B = 24, T = 10, R = 12
  const x = (i: number) => L + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - L - R))
  const y = (v: number) => T + (1 - v / 100) * (H - T - B)
  const i = at ?? points.length - 1, p = points[i]
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = ((e.clientX - r.left) / r.width * W - L) / (W - L - R)
    setAt(Math.max(0, Math.min(points.length - 1, Math.round(f * (points.length - 1)))))
  }
  const line = points.map((q, k) => `${k ? 'L' : 'M'}${x(k)},${y(q.value)}`).join('')
  return (
    <figure className="chart">
      <figcaption><strong>{Math.round(p.value)}</strong> {at === null ? 'today' : fmt(p.day)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
        role="img" aria-label={`Momentum from ${Math.round(points[0].value)} on ${fmt(points[0].day)} to ${Math.round(points.at(-1)!.value)} today`}>
        {[0, 50, 100].map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        <text x={L} y={H - 4}>{fmt(points[0].day, { day: 'numeric', month: 'short' })}</text>
        {points.length > 1 && <text x={W - R} y={H - 4} textAnchor="end">Today</text>}
        <path className="line" d={line} />
        {at !== null && <line className="cross" x1={x(i)} x2={x(i)} y1={T} y2={H - B} />}
        <circle cx={x(i)} cy={y(p.value)} r="5" />
      </svg>
    </figure>
  )
}

const WEEKS = 18
function Calendar({ counts, today }: { counts: Map<string, number>; today: string }) {
  const [over, setOver] = useState<string | null>(null)
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const days = range(addDays(monday, -7 * (WEEKS - 1)), addDays(monday, 6))
  const level = (n: number) => (n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 9 ? 3 : 4)
  const shown = over ?? today, n = counts.get(shown) ?? 0
  const total = days.reduce((s, d) => s + (counts.get(d) ?? 0), 0)
  return (
    <figure className="calendar">
      <figcaption><strong>{n}</strong> finished {shown === today ? 'today' : `on ${fmt(shown)}`}</figcaption>
      <div className="cells" role="img" aria-label={`${total} things finished in the last ${WEEKS} weeks`} onPointerLeave={() => setOver(null)}>
        {days.map(d => <span key={d} data-level={d > today ? 'future' : level(counts.get(d) ?? 0)} onPointerEnter={() => d <= today && setOver(d)} />)}
      </div>
      <p className="hint">The last {WEEKS} weeks, Monday at the top. A stronger colour means more finished.</p>
    </figure>
  )
}

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`

export function Progress({ data, today }: { data: Data; today: string }) {
  const { areas, habits, checkins, tasks } = data
  const counts = activity(checkins, tasks)
  const points = momentum(habits, checkins, today).slice(-60)
  const byArea = areaCounts(data, addDays(today, -29))
  const areaRows = [...areas, ...(byArea.has(null) ? [{ id: null, name: 'No area', icon: '' }] : [])].map(a => ({ ...a, n: byArea.get(a.id) ?? 0 }))
  const most = Math.max(1, ...areaRows.map(a => a.n))
  const week = range(addDays(today, -6), today)

  if (!habits.length && !counts.size)
    return <section className="day"><h1>Nothing to show yet</h1><p>Finish a habit or a task on the Today page and it will appear here.</p></section>

  return (
    <div className="progress">
      <h1>Progress</h1>
      <div className="columns">
        {points.length > 0 && (
          <section>
            <h2>Momentum</h2>
            <MomentumChart points={points} />
            <p className="hint">Climbs each day you keep your habits. A missed day takes a tenth of it, never all of it.</p>
          </section>
        )}
        <section><h2>Activity</h2><Calendar counts={counts} today={today} /></section>
      </div>
      <section>
        <h2>Areas of life</h2>
        <p className="hint">Habits and tasks finished in the last 30 days.</p>
        <ul className="area-bars">
          {areaRows.map(a => (
            <li key={a.id}><span>{a.icon} {a.name}</span><div><i style={{ width: `${(a.n / most) * 100}%` }} /></div><span className="num">{a.n}</span></li>
          ))}
        </ul>
      </section>
      {habits.length > 0 && (
        <section>
          <h2>Your habits, last 7 days</h2>
          <p className="hint">Forgot to tick one? Press the day to fix it.{habits.some(h => h.levels) && ' Press again to go up a level: half is the minimum, full is the target, yellow is the bonus.'}</p>
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Habit</th>{week.map(d => <th key={d} scope="col">{d === today ? 'Today' : fmt(d, { weekday: 'short' })}</th>)}<th scope="col">Streak</th><th scope="col">Best</th><th scope="col">Momentum</th><th scope="col">Times done</th></tr></thead>
              <tbody>
                {habits.map(h => {
                  const own = checkins.filter(c => c.habitId === h.id)
                  const score = Math.round(momentum([h], own, today).at(-1)?.value ?? 0)
                  const run = streak(h, own, today)
                  return (
                    <tr key={h.id} data-color={h.color % 6}>
                      <th scope="row">{h.icon} {h.name}</th>
                      {week.map(d => {
                        const level = own.find(c => c.day === d)?.level ?? 0
                        const next = (h.levels ? (level + 1) % 4 : level ? 0 : 2) as Level | 0
                        const planned = h.schedule.kind !== 'days' || h.schedule.days.includes(weekday(d))
                        return <td key={d}><button className="dot" aria-pressed={!!level} data-level={level} data-planned={planned}
                          aria-label={`${h.name}, ${fmt(d)}${level && h.levels ? `, ${LEVEL_NAMES[level].toLowerCase()}` : ''}`}
                          onClick={() => { next ? playDone(counts.get(d) ?? 0, next) : playUndo(); void setCheckin(h, d, next) }} /></td>
                      })}
                      <td className="num">{run.current > 0 && '🔥 '}{count(run.current, run.unit)}</td>
                      <td className="num">{count(run.best, run.unit)}</td>
                      <td className="score"><div className="meter"><span style={{ width: `${score}%` }} /></div><span className="num">{score}</span></td>
                      <td className="num">{own.length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
