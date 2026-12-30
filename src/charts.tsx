import { useState, type PointerEvent } from 'react'
import { addDays, range, toDate, weekday, type Area } from './logic'
import { number } from './ui'

const fmt = (day: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => toDate(day).toLocaleDateString('en', o)
const short = (day: string) => fmt(day, { day: 'numeric', month: 'short' })
const W = 640, H = 200, L = 40, B = 24, T = 10, R = 12
/** Which of `n` evenly spaced points the pointer is over. */
const over = (e: PointerEvent<SVGSVGElement>, n: number, band: boolean) => {
  const r = e.currentTarget.getBoundingClientRect(), f = ((e.clientX - r.left) / r.width * W - L) / (W - L - R)
  return Math.max(0, Math.min(n - 1, band ? Math.floor(f * n) : Math.round(f * (n - 1))))
}

export function MomentumChart({ points }: { points: { day: string; value: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  const x = (i: number) => L + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - L - R)), y = (v: number) => T + (1 - v / 100) * (H - T - B)
  const i = Math.min(at ?? points.length - 1, points.length - 1), p = points[i]
  const move = (e: PointerEvent<SVGSVGElement>) => setAt(over(e, points.length, false))
  return (
    <figure className="chart">
      <figcaption><strong>{Math.round(p.value)}</strong> {at === null ? 'today' : fmt(p.day)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
        role="img" aria-label={`Momentum from ${Math.round(points[0].value)} on ${fmt(points[0].day)} to ${Math.round(points.at(-1)!.value)} today`}>
        {[0, 50, 100].map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        <text x={L} y={H - 4}>{short(points[0].day)}</text>
        {points.length > 1 && <text x={W - R} y={H - 4} textAnchor="end">Today</text>}
        <path className="line" d={points.map((q, k) => `${k ? 'L' : 'M'}${x(k)},${y(q.value)}`).join('')} />
        {at !== null && <line className="cross" x1={x(i)} x2={x(i)} y1={T} y2={H - B} />}
        <circle cx={x(i)} cy={y(p.value)} r="5" />
      </svg>
    </figure>
  )
}

/** Amount per day, with the target as a line. */
export function AmountChart({ days, target, unit }: { days: { day: string; amount: number }[]; target: number; unit: string }) {
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max(target * 1.15, ...days.map(d => d.amount)), slot = (W - L - R) / days.length
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const i = at ?? days.length - 1, move = (e: PointerEvent<SVGSVGElement>) => setAt(over(e, days.length, true))
  return (
    <figure className="chart">
      <figcaption><strong>{number(days[i].amount)}</strong> {unit} {at === null ? 'today' : fmt(days[i].day)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
        role="img" aria-label={`${number(days.reduce((s, d) => s + d.amount, 0))} ${unit} in the last ${days.length} days, target ${number(target)} a day`}>
        <line className="grid" x1={L} x2={W - R} y1={y(0)} y2={y(0)} />
        {days.map((d, k) => d.amount > 0 && <rect key={d.day} className="column" data-on={at === null || k === i} x={L + k * slot + 1.5} width={slot - 3} y={y(d.amount)} height={y(0) - y(d.amount)} rx={3} />)}
        <line className="target" x1={L} x2={W - R} y1={y(target)} y2={y(target)} />
        <text x={L - 8} y={y(target) + 4} textAnchor="end">{number(target)}</text><text x={L - 8} y={y(0) + 4} textAnchor="end">0</text>
        <text x={L} y={H - 4}>{short(days[0].day)}</text><text x={W - R} y={H - 4} textAnchor="end">Today</text>
      </svg>
    </figure>
  )
}

const WEEKS = 18
export function Calendar({ values, today, scale, caption, hint }: { values: Map<string, number>; today: string; scale: (n: number) => number; caption: (n: number, day: string) => string; hint: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const monday = addDays(today, -((weekday(today) + 6) % 7)), days = range(addDays(monday, -7 * (WEEKS - 1)), addDays(monday, 6))
  const shown = hover ?? today
  return (
    <figure className="calendar">
      <figcaption>{caption(values.get(shown) ?? 0, shown === today ? 'today' : `on ${fmt(shown)}`)}</figcaption>
      <div className="cells" role="img" aria-label={`Active on ${days.filter(d => values.get(d)).length} days in the last ${WEEKS} weeks`} onPointerLeave={() => setHover(null)}>
        {days.map(d => <span key={d} data-level={d > today ? 'future' : scale(values.get(d) ?? 0)} onPointerEnter={() => d <= today && setHover(d)} />)}
      </div>
      <p className="hint">The last {WEEKS} weeks, Monday at the top. {hint}</p>
    </figure>
  )
}

/** One spoke per area, like a player card. */
export function Wheel({ scores }: { scores: { area: Area; score: number | null }[] }) {
  const n = scores.length, size = 116, cx = 240, cy = 160
  const point = (i: number, v: number) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [cx + Math.cos(a) * size * v, cy + Math.sin(a) * size * v] as const }
  const ring = (v: number) => scores.map((_, i) => point(i, v).join(',')).join(' ')
  return (
    <svg className="wheel" viewBox="0 0 480 320" role="img" aria-label={scores.map(s => `${s.area.name}: ${s.score === null ? 'nothing to score yet' : `${s.score}%`}`).join(', ')}>
      {[0.25, 0.5, 0.75, 1].map(v => <polygon key={v} className="wheel-ring" points={ring(v)} />)}
      {scores.map((s, i) => { const [x, y] = point(i, 1); return <line key={s.area.id} className="wheel-ring" x1={cx} y1={cy} x2={x} y2={y} /> })}
      <polygon className="wheel-shape" points={scores.map((s, i) => point(i, (s.score ?? 0) / 100).join(',')).join(' ')} />
      {scores.map((s, i) => { const [x, y] = point(i, (s.score ?? 0) / 100); return s.score !== null && <circle key={s.area.id} cx={x} cy={y} r="4.5" /> })}
      {scores.map((s, i) => {
        const [x, y] = point(i, 1.13), side = Math.abs(x - cx) < 12 ? 'middle' : x > cx ? 'start' : 'end'
        const name = s.area.name.length > 14 ? `${s.area.name.slice(0, 13)}…` : s.area.name
        return (
          <text key={s.area.id} x={x} y={y + (y < cy - size ? -12 : y > cy + size * 0.6 ? 10 : 0)} textAnchor={side}>
            <tspan className="wheel-score" data-none={s.score === null}>{s.score === null ? '–' : `${s.score}%`}</tspan><tspan x={x} dy="17">{s.area.icon} {name}</tspan>
          </text>
        )
      })}
    </svg>
  )
}
