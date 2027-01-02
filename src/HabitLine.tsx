import { useEffect, useRef, useState } from 'react'
import { addsUp, lookOf, ruleNow, ruleOn, standing, streak, type Habit } from './logic'
import { useApp } from './app-context'
import { usePress } from './press'
import { paint } from './colors'
import { StartClock } from './TaskRow'
import { count, number, readNumber } from './ui'

export const LEVELS = { 1: 'Commit', 2: 'Target', 3: 'Bonus' } as const
/** Reads "20", "2,5" or "+5" on top of what is there. Null if it isn't an amount. */
export function readAmount(text: string, now: number): number | null {
  const typed = text.trim()
  if (!typed) return 0
  const n = readNumber(typed.replace(/^\+/, ''))
  if (n === null || n < 0) return null
  return Math.round((typed.startsWith('+') ? now + n : n) * 100) / 100
}

/** "Daily", "3 times a week", "20 pages a month". */
export function howOften(h: Habit): string {
  const r = ruleNow(h), e = r.every
  return e.kind === 'day' ? (e.days.length === 7 ? 'Daily' : `${e.days.length} days a week`) : e.kind === 'every' ? `Every ${e.n} days` : addsUp(r) ? `${number(r.measure!.target)} ${r.measure!.unit} a ${e.kind}` : e.times === 1 ? `Once a ${e.kind}` : `${e.times} times a ${e.kind}`
}

/** One habit on one day, as a line: tick, amount and levels. */
export function HabitLine({ habit: h, day }: { habit: Habit; day: string }) {
  const { data, today, own: ownOf, setHabit, edit } = useApp()
  const own = ownOf(h), r = ruleOn(h, day), m = r.measure, s = standing(h, own, day), sums = addsUp(r), look = lookOf(data, h), run = streak(h, own, today)
  const field = useRef<HTMLInputElement>(null), shown = s.amount ? String(s.amount) : ''
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown, day])
  const future = day > today, others = sums && s.progress ? s.progress.count - s.amount : 0
  const save = (el: Element) => {
    const next = readAmount(text, s.amount)
    if (next === null || next === s.amount) return setText(shown)
    setHabit(h, day, next, el)
  }
  const press = usePress(el => { if (future) return; if (sums) field.current?.focus(); else setHabit(h, day, s.level ? 0 : (m?.target ?? 1), el) }, () => edit('habits', h.id))
  const steps = m?.levels ? ([[1, m.levels.min], [2, m.target], [3, m.levels.bonus]] as const) : []
  const facts = [
    !r.must && 'Nice-to',
    s.progress && (sums ? `${number(s.progress.count)} of ${number(s.progress.of)} ${m!.unit} this ${s.progress.period}` : `${s.progress.count} of ${s.progress.of} this ${s.progress.period}`),
    run.current > 1 && `🔥 ${count(run.current, run.unit)}`,
  ].filter(Boolean)

  return (
    <div className="line" style={paint(look.color)} data-level={s.level} data-nice={!r.must} data-future={future}>
      <button className="line-main" aria-pressed={s.level > 0} disabled={future} title={h.name}
        {...press}>
        <svg className="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5" pathLength={1} /></svg>
        {look.icon && <span className="line-icon" aria-hidden="true">{look.icon}</span>}
        <span className="line-text"><span className="line-name">{h.name}</span>{facts.length > 0 && <span className="line-facts">{facts.join(' · ')}</span>}</span>
      </button>
      {day === today && <StartClock link={{ table: 'habits', id: h.id }} name={h.name} />}
      {m && (
        <label className="amount">
          <input ref={field} inputMode="decimal" value={text} placeholder="0" disabled={future} aria-label={`${h.name}, ${m.unit || 'amount'}`} title="Type an amount, or +5 to add to it"
            onChange={e => setText(e.target.value)} onFocus={e => e.target.select()} onBlur={e => save(e.currentTarget)}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(shown) }} />
          <span>{m.levels || sums ? m.unit : `/ ${number(m.target)} ${m.unit}`}</span>
        </label>
      )}
      {steps.length > 0 && (
        <div className="levels" role="group" aria-label="Levels">
          {steps.map(([l, n]) => {
            const value = Math.round((n - others) * 100) / 100, at = s.level === l && s.amount === value
            return <button key={l} disabled={future || value <= 0} aria-pressed={s.level === l} data-reached={s.level >= l} title={`${LEVELS[l]}: ${number(n)} ${m!.unit}`} aria-label={`${h.name}, ${LEVELS[l]}, ${number(n)} ${m!.unit}`}
              onClick={e => setHabit(h, day, at ? 0 : value, e.currentTarget)}>{number(n)}</button>
          })}
        </div>
      )}
    </div>
  )
}
