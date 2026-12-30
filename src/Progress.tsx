import { useState, type PointerEvent } from 'react'
import { setCheckin } from './db'
import { playDone, playUndo } from './feedback'
import { activity, addDays, checkinId, momentum, range, toDate, weekday, type Data } from './logic'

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

export function Progress({ data: { habits, checkins, tasks }, today }: { data: Data; today: string }) {
  const counts = activity(checkins, tasks)
  const points = momentum(habits, checkins, today).slice(-60)
  const ticked = new Set(checkins.map(c => c.id))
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
      {habits.length > 0 && (
        <section>
          <h2>Your habits, last 7 days</h2>
          <p className="hint">Forgot to tick one? Press the day to fix it.</p>
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Habit</th>{week.map(d => <th key={d} scope="col">{d === today ? 'Today' : fmt(d, { weekday: 'short' })}</th>)}<th scope="col">Momentum</th><th scope="col">Times done</th></tr></thead>
              <tbody>
                {habits.map(h => {
                  const own = checkins.filter(c => c.habitId === h.id)
                  const score = Math.round(momentum([h], own, today).at(-1)?.value ?? 0)
                  return (
                    <tr key={h.id} data-color={h.color % 6}>
                      <th scope="row">{h.name}</th>
                      {week.map(d => {
                        const on = ticked.has(checkinId(h.id, d))
                        return <td key={d}><button className="dot" aria-pressed={on} aria-label={`${h.name}, ${fmt(d)}`} data-planned={h.days.includes(weekday(d))}
                          onClick={() => { on ? playUndo() : playDone(counts.get(d) ?? 0); void setCheckin(h.id, d, !on) }} /></td>
                      })}
                      <td><div className="meter"><span style={{ width: `${score}%` }} /></div><span className="num">{score}</span></td>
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
