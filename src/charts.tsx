import { useState, type PointerEvent } from 'react'
import { addDays, dayLetters, daysBetween, firstWeekday, range, shortDate, smooth, weekOf, type Area, type Goal, type Stage } from './logic'
import { count, number } from './ui'

const fmt = (day: string) => `${dayLetters(day)}, ${shortDate(day)}`
const short = (day: string) => shortDate(day, false)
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
      <figcaption><strong>{Math.floor(p.value)}</strong> {at === null ? 'today' : fmt(p.day)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
        role="img" aria-label={`Momentum from ${Math.round(points[0].value)} on ${fmt(points[0].day)} to ${Math.round(points.at(-1)!.value)} today`}>
        {[0, 50, 100].map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        <text x={L} y={H - 4}>{short(points[0].day)}</text>
        {points.length > 1 && <text x={W - R} y={H - 4} textAnchor="end">Today</text>}
        <path className="trace" d={points.map((q, k) => `${k ? 'L' : 'M'}${x(k)},${y(q.value)}`).join('')} />
        {at !== null && <line className="cross" x1={x(i)} x2={x(i)} y1={T} y2={H - B} />}
        <circle cx={x(i)} cy={y(p.value)} r="5" />
      </svg>
    </figure>
  )
}

/** "in 12 days", "in 5 months" */
const howLong = (s: Stage) => { const d = Math.max(1, daysBetween(s.start, s.day)); return `in ${d < 60 ? count(d, 'day') : count(Math.round(d / 30.4), 'month')}` }
/** The whole way of a goal: a dot for every stage reached, and a dashed line to the target it is heading for. */
export function GoalChart({ goal: g, series, today }: { goal: Goal; series: { day: string; value: number }[]; today: string }) {
  const [at, setAt] = useState<{ day: string; value: number; stage?: Stage } | null>(null)
  const first = series[0], last = series.at(-1)!, start = g.stages[0]?.start ?? g.createdDay, end = g.doneDay ?? (g.due > today ? g.due : today), days = Math.max(1, daysBetween(start, end))
  const stages: Stage[] = g.doneDay && g.doneValue !== null ? [...g.stages, { from: g.from, start: g.createdDay, target: g.target, due: g.due, value: g.doneValue, day: g.doneDay }] : g.stages
  const all = [...series.map(p => p.value), g.target, ...stages.map(s => s.value)], low = Math.min(...all), high = Math.max(...all), left = 52
  const x = (day: string) => left + (daysBetween(start, day) / days) * (W - left - R), y = (v: number) => T + 8 + (1 - (v - low) / (high - low || 1)) * (H - T - B - 16)
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W, near = stages.find(s => Math.abs(x(s.day) - px) < 11)
    if (near) return setAt({ day: near.day, value: near.value, stage: near })
    const day = addDays(start, Math.max(0, Math.min(days, Math.round(((px - left) / (W - left - R)) * days)))), known = day > last.day ? last.day : day
    setAt({ day: known, value: [...series].reverse().find(p => p.day <= known)?.value ?? first.value })
  }
  const unit = g.unit ? ` ${g.unit}` : ''
  return (
    <figure className="chart goal-chart">
      <figcaption>{at?.stage ? <><strong>{number(at.stage.target)}</strong>{unit} reached on {shortDate(at.stage.day)}, {howLong(at.stage)}</> : <><strong>{number((at ?? last).value)}</strong>{unit} {!at || at.day === today ? (g.doneDay ? `on ${shortDate(g.doneDay)}` : 'today') : `on ${shortDate(at.day)}`}</>}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} role="img"
        aria-label={`From ${number(first.value)} to ${number(last.value)}${unit}, heading for ${number(g.target)}. ${stages.map(s => `${number(s.target)} reached on ${shortDate(s.day)}, ${howLong(s)}`).join('. ')}`}>
        {[...new Set([first.value, g.target])].map(v => <g key={v}><line className="grid" x1={left} x2={W - R} y1={y(v)} y2={y(v)} /><text x={left - 8} y={y(v) + 4} textAnchor="end">{number(v)}</text></g>)}
        <text x={left} y={H - 4}>{shortDate(start)}</text><text x={W - R} y={H - 4} textAnchor="end">{shortDate(end)}</text>
        {!g.doneDay && last.day < g.due && (g.target - last.value) * (g.target - g.from) > 0 && <line className="aim" x1={x(last.day)} y1={y(last.value)} x2={x(g.due)} y2={y(g.target)} />}
        <path className="trace" d={series.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join('')} />
        {at && !at.stage && <><line className="cross" x1={x(at.day)} x2={x(at.day)} y1={T} y2={H - B} /><circle cx={x(at.day)} cy={y(at.value)} r="4.5" /></>}
        {!at && !g.doneDay && <circle cx={x(last.day)} cy={y(last.value)} r="4.5" />}
        {stages.map(s => <circle key={s.day + s.target} className="stage-dot" data-on={at?.stage?.day === s.day} cx={x(s.day)} cy={y(s.value)} r="7" />)}
      </svg>
    </figure>
  )
}

/** Amount per day, with the target as a line. */
export function AmountChart({ days, target, unit }: { days: { day: string; amount: number }[]; target: number | null; unit: string }) {
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max((target ?? 1) * 1.15, ...days.map(d => d.amount)), slot = (W - L - R) / days.length
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const i = at ?? days.length - 1, move = (e: PointerEvent<SVGSVGElement>) => setAt(over(e, days.length, true))
  return (
    <figure className="chart">
      <figcaption><strong>{number(days[i].amount)}</strong> {unit} {at === null ? 'today' : fmt(days[i].day)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
        role="img" aria-label={`${number(days.reduce((s, d) => s + d.amount, 0))} ${unit} in the last ${days.length} days${target ? `, target ${number(target)} a day` : ''}`}>
        <line className="grid" x1={L} x2={W - R} y1={y(0)} y2={y(0)} />
        {days.map((d, k) => d.amount > 0 && <rect key={d.day} className="column" data-on={at === null || k === i} x={L + k * slot + 1.5} width={slot - 3} y={y(d.amount)} height={y(0) - y(d.amount)} rx={3} />)}
        {target && <><line className="target" x1={L} x2={W - R} y1={y(target)} y2={y(target)} /><text x={L - 8} y={y(target) + 4} textAnchor="end">{number(target)}</text></>}
        <text x={L - 8} y={y(0) + 4} textAnchor="end">0</text>
        <text x={L} y={H - 4}>{short(days[0].day)}</text><text x={W - R} y={H - 4} textAnchor="end">Today</text>
      </svg>
    </figure>
  )
}

const WEEKS = 18
export function Calendar({ values, today, scale, caption, hint, picked, onPick }: { values: Map<string, number>; today: string; scale: (n: number) => number; caption: (n: number, day: string) => string; hint?: string; picked?: string | null; onPick?: (day: string) => void }) {
  const [hover, setHover] = useState<string | null>(null)
  const last = weekOf(today), days = range(addDays(last, -7 * (WEEKS - 1)), addDays(last, 6))
  const shown = hover ?? picked ?? today
  return (
    <figure className="calendar">
      <figcaption>{caption(values.get(shown) ?? 0, shown === today ? 'today' : `on ${fmt(shown)}`)}</figcaption>
      <div className="cells" data-press={!!onPick || undefined} role="img" aria-label={`Active on ${days.filter(d => values.get(d)).length} days in the last ${WEEKS} weeks`} onPointerLeave={() => setHover(null)}>
        {days.map(d => <span key={d} data-level={d > today ? 'future' : scale(values.get(d) ?? 0)} data-picked={d === picked || undefined} onPointerEnter={() => d <= today && setHover(d)} onClick={onPick && d <= today ? () => onPick(d) : undefined} />)}
      </div>
      {hint && <p className="hint">The last {WEEKS} weeks, {firstWeekday() === 1 ? 'Monday' : 'Sunday'} at the top. {hint}</p>}
    </figure>
  )
}

/** The score of every day that has one, and the line that runs through them. Days without a score are left out. */
export function ScoreChart({ scores, days, faces, onPick }: { scores: Map<string, number>; days: string[]; faces: (day: string) => string[]; onPick: (day: string) => void }) {
  const [at, setAt] = useState<number | null>(null), n = days.length, left = 26
  const x = (i: number) => left + (i / (n - 1)) * (W - left - R), y = (v: number) => T + 4 + ((5 - v) / 4) * (H - T - B - 10)
  const all = days.flatMap((day, i) => { const value = scores.get(day); return value === undefined ? [] : [{ at: i, day, value }] }), line = smooth(all, 0, n - 1)
  const near = at === null ? all.at(-1) : all.reduce<(typeof all)[number] | undefined>((best, p) => (!best || Math.abs(p.at - at) < Math.abs(best.at - at) ? p : best), undefined)
  const where = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.round((((e.clientX - r.left) / r.width) * W - left) / (W - left - R) * (n - 1)) }
  const months = days.flatMap((d, i) => (d.endsWith('-01') && i > 3 && i < n - 5 ? [{ i, d }] : []))
  return (
    <figure className="chart score-chart">
      {near && <figcaption><strong>{faces(near.day)[near.value - 1]} {near.value}</strong> {fmt(near.day)}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Day scores: ${all.length} in the last ${n} days`} onPointerMove={e => setAt(where(e))} onPointerLeave={() => setAt(null)} onClick={() => near && onPick(near.day)}>
        {[1, 2, 3, 4, 5].map(v => <g key={v}><line className="grid" x1={left} x2={W - R} y1={y(v)} y2={y(v)} /><text x={left - 10} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {months.map(({ i, d }) => <text key={d} x={x(i)} y={H - 6} textAnchor="middle">{short(d)}</text>)}
        {line.length > 1 && <path className="trace" d={`M${line.map(p => `${x(p.at).toFixed(1)} ${y(p.value).toFixed(1)}`).join('L')}`} />}
        {all.map(p => <circle key={p.day} className="score-dot" data-on={p === near} cx={x(p.at)} cy={y(p.value)} r={p === near ? 6 : 3.6} />)}
      </svg>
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
