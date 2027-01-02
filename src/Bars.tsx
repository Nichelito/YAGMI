import type { CSSProperties } from 'react'
import { addDays, dayLetters, daySummary, isHoliday, monthEnd, monthOf, range, shortDate, trendOf, weekOf, type Share } from './logic'
import { useApp } from './app-context'
import { lineFor, rankOf } from './messages'
import { usePrefs } from './prefs'

/** From a cold dark blue to a bright green at 100%. */
export const heat = (share: number) => `oklch(${(0.45 + 0.37 * share).toFixed(3)} ${(0.15 + 0.07 * share).toFixed(3)} ${(266 - 118 * share).toFixed(1)})`

type Leveled = { total: number; target: number; bonus: number }
function Bar({ part, name, leveled }: { part: Share; name?: string; leveled?: Leveled }) {
  const share = part.total ? part.value / part.total : 0, gold = leveled?.total ? leveled : null
  return (
    <div className="bar" data-empty={share === 0} data-full={part.total > 0 && part.done === part.total} style={{ '--share': share, '--now': heat(share) } as CSSProperties}>
      {name && <p className="bar-name">{name}<span>{part.done} of {part.total}</span></p>}
      <div className="bar-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={name ?? 'The day'}>
        <div className="bar-fill" />
        {gold && <svg className="bar-ring" aria-hidden="true"><rect pathLength={1} style={{ strokeDashoffset: 1 - gold.bonus / gold.total, opacity: gold.bonus ? 1 : 0 }} /></svg>}
      </div>
      {gold && (
        <div className="bar-gold" role="progressbar" aria-valuemin={0} aria-valuemax={gold.total} aria-valuenow={gold.target} aria-label="Targets reached"
          title={`${gold.target} of ${gold.total} targets reached, ${gold.bonus} with a bonus`}><i style={{ width: `${(gold.target / gold.total) * 100}%` }} /></div>
      )}
    </div>
  )
}
export function DayBars({ day }: { day: string }) {
  const { data, today } = useApp(), { bar } = usePrefs()
  const s = daySummary(data, day, today)
  // A day off has nothing to fill up.
  if (isHoliday(day)) return null
  if (bar === 'split') return (
    <div className="bars">
      {s.habits.total > 0 && <Bar name="Habits" part={s.habits} leveled={s.leveled} />}
      {s.tasks.total > 0 && <Bar name="Tasks" part={s.tasks} />}
    </div>
  )
  const part = bar === 'habits' ? s.habits : s.all
  return part.total > 0 ? <div className="bars"><Bar part={part} leveled={s.leveled} /></div> : null
}

/** The week as seven columns and the month as a row of dots, each day in the colour of how complete it was. */
export function Stretch({ day, onPick }: { day: string; onPick?: (day: string) => void }) {
  const { data, today, points } = useApp(), first = points[0]?.day ?? today
  const share = (d: string) => { if (d > today || isHoliday(d)) return null; const s = daySummary(data, d, today).all; return s.total && (d >= first || s.done) ? s.value / s.total : null }
  const off = (d: string) => d <= today && isHoliday(d)
  const week = range(weekOf(day), addDays(weekOf(day), 6)).map(d => ({ d, v: share(d) })), month = range(monthOf(day), monthEnd(day)).map(d => ({ d, v: share(d) }))
  const mean = (l: { v: number | null }[]) => { const k = l.filter(x => x.v !== null); return k.length ? `${Math.round((100 * k.reduce((s, x) => s + x.v!, 0)) / k.length)}%` : '–' }
  const says = (d: string, v: number | null) => `${shortDate(d)}: ${isHoliday(d) && d <= today ? 'holiday' : v === null ? 'nothing planned' : `${Math.round(v * 100)}%`}`
  return (
    <div className="stretch">
      <figure>
        <figcaption>This week <strong>{mean(week)}</strong></figcaption>
        <div className="week-columns">
          {week.map(({ d, v }) => (
            <button key={d} disabled={!onPick} data-now={d === today} aria-pressed={!!onPick && d === day} title={says(d, v)} aria-label={says(d, v)} onClick={() => onPick?.(d)}>
              <span data-off={off(d)}>{off(d) && <b aria-hidden="true">🌴</b>}<i style={{ height: `${v ? Math.max(8, v * 100) : 0}%`, background: heat(v ?? 0) }} /></span>{dayLetters(d)[0]}
            </button>
          ))}
        </div>
      </figure>
      <figure>
        <figcaption>This month <strong>{mean(month)}</strong></figcaption>
        <div className="month-dots">
          {month.map(({ d, v }) => <button key={d} disabled={!onPick} data-now={d === today} title={says(d, v)} aria-label={says(d, v)} onClick={() => onPick?.(d)}>{off(d) && <b aria-hidden="true">🌴</b>}<i hidden={off(d)} style={v ? { background: heat(v), opacity: 0.35 + 0.65 * v } : undefined} /></button>)}
        </div>
      </figure>
    </div>
  )
}

const TREND = { up: ['↑', 'Rising'], flat: ['→', 'Holding'], down: ['↓', 'Falling for days'] } as const
/** The score, where it is heading, the badge, and a word for today. */
export function MomentumCard() {
  const { data, today, points } = useApp()
  if (!data.habits.length) return null
  const value = points.at(-1)?.value ?? 0, rank = rankOf(value), trend = trendOf(points), line = lineFor(value, trend, today, data.profile?.name.trim() ?? '')
  return (
    <section className="momentum" style={{ '--rank': rank.color } as CSSProperties} data-fire={rank.from === 90} aria-label="Momentum">
      <div className="momentum-score">
        <strong>{Math.floor(value)}</strong>
        <span className="trend" data-trend={trend} role="img" aria-label={TREND[trend][1]} title={TREND[trend][1]}>{TREND[trend][0]}</span>
        <span className="momentum-word">momentum</span>
      </div>
      <div>
        <p className="badge"><span aria-hidden="true">{rank.icon}</span> {rank.name}</p>
        {line.author ? <blockquote>“{line.text}” <cite title={line.source}>{line.author}</cite></blockquote> : <p className="message">{line.text}</p>}
      </div>
    </section>
  )
}
