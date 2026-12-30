import { useEffect, useState } from 'react'
import { standing, streak, total, type Habit } from './logic'
import { useApp } from './app-context'
import { count, number, readNumber } from './ui'

/** The amount for the day, typed into the sentence. "+5" adds to what is there. */
function Amount({ habit: h, day, amount }: { habit: Habit; day: string; amount: number }) {
  const { setHabit } = useApp()
  const m = h.measure!, shown = amount ? String(amount) : ''
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown, day])
  const save = (el: Element) => {
    const typed = text.trim(), n = typed ? readNumber(typed.replace(/^\+/, '')) : 0
    const next = n === null ? null : typed.startsWith('+') ? amount + n : n
    if (next === null || next < 0) return setText(shown)
    if (next === amount) return setText(shown)
    setHabit(h, day, Math.round(next * 100) / 100, el)
  }
  return (
    // Keeps selecting text from starting a drag.
    <label className="amount" onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>
      <input inputMode="decimal" value={text} placeholder="0" aria-label={`${h.name}, ${m.unit || 'amount'}`} title="Type an amount, or +5 to add to it"
        onChange={e => setText(e.target.value)} onFocus={e => e.target.select()} onBlur={e => save(e.currentTarget)}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(shown) }} />
      <span>{m.levels ? m.unit : `of ${number(m.target)} ${m.unit}`}</span>
    </label>
  )
}

export function HabitPad({ habit: h, day, onEdit, showTotal = false }: { habit: Habit; day: string; onEdit?: () => void; showTotal?: boolean }) {
  const { data, setHabit } = useApp()
  const own = data.checkins.filter(c => c.habitId === h.id), entry = own.find(c => c.day === day)
  const level = entry?.level ?? 0, amount = entry?.amount ?? 0, m = h.measure
  const { due, count: times, times: wanted } = standing(h, own, day)
  const run = streak(h, own, day), sum = total(h, own), kind = h.schedule.kind
  const quiet = !entry && (kind === 'days' ? !due : times >= wanted)
  const steps = m?.levels ? ([[1, 'minimum', m.levels.min], [2, 'target', m.target], [3, 'bonus', m.levels.bonus]] as const) : []
  const facts = [
    kind !== 'days' ? `${times} of ${wanted} this ${kind}` : quiet ? 'Not planned' : '',
    run.current > 1 ? `🔥 ${count(run.current, run.unit)} in a row` : '',
    showTotal && sum.n > 0 ? `${number(sum.n)} ${sum.unit} so far` : '',
  ].filter(Boolean)

  return (
    <div className="pad" data-color={h.color % 6} data-level={level} data-quiet={quiet}>
      <button className="pad-main" aria-pressed={!!level} onClick={e => setHabit(h, day, level ? 0 : (m?.target ?? 1), e.currentTarget)}>
        <span className="pad-top">
          {h.icon && <span className="pad-icon" aria-hidden="true">{h.icon}</span>}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5" pathLength={1} /></svg>
        </span>
        <span className="pad-name">{h.name}</span>
        {facts.map(f => <span key={f} className="pad-fact">{f}</span>)}
      </button>
      {m && <Amount habit={h} day={day} amount={amount} />}
      {steps.length > 0 && (
        <div className="levels" role="group" aria-label="Levels">
          {steps.map(([l, name, n]) => (
            <button key={l} aria-pressed={level === l} data-reached={level >= l} title={`${name[0].toUpperCase()}${name.slice(1)}: ${number(n)} ${m!.unit}`} aria-label={`${h.name}, ${name}, ${number(n)} ${m!.unit}`}
              onClick={e => setHabit(h, day, level === l && amount === n ? 0 : n, e.currentTarget)}>{number(n)}</button>
          ))}
        </div>
      )}
      {onEdit && (
        <button className="pad-edit" aria-label={`Edit ${h.name}`} title="Edit" onClick={onEdit}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        </button>
      )}
    </div>
  )
}
