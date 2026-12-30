import type { CSSProperties } from 'react'
import { barMode } from './feedback'
import { daySummary, type Part } from './logic'
import { useApp } from './app-context'

type Leveled = { total: number; target: number; bonus: number }
/** Starts a cold dark blue and warms up to a bright green at 100%. */
function Bar({ part, name, leveled }: { part: Part; name?: string; leveled?: Leveled }) {
  const share = part.total ? part.value / part.total : 0
  const color = `oklch(${(0.4 + 0.42 * share).toFixed(3)} ${(0.15 + 0.07 * share).toFixed(3)} ${(266 - 118 * share).toFixed(1)})`
  const gold = leveled?.total ? leveled : null
  return (
    <div className="bar" data-full={part.total > 0 && part.done === part.total} style={{ '--share': share, '--now': color } as CSSProperties}>
      {name && <p className="bar-name">{name}<span>{part.done} of {part.total}</span></p>}
      <div className="bar-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={name ?? 'Today'}>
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

export function DayBars() {
  const { data, today } = useApp()
  const s = daySummary(data, today)
  if (barMode.value === 'split') return (
    <div className="bars">
      {s.habits.total > 0 && <Bar name="Habits" part={s.habits} leveled={s.leveled} />}
      {s.tasks.total > 0 && <Bar name="Tasks" part={s.tasks} />}
    </div>
  )
  const part = barMode.value === 'habits' ? s.habits : s.all
  return part.total > 0 ? <div className="bars"><Bar part={part} leveled={s.leveled} /></div> : null
}
