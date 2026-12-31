import { useState, type FormEvent } from 'react'
import { logGoal } from './db'
import { goalState, nameDay, shortDate, type Goal, type Stage } from './logic'
import { useApp } from './app-context'
import { celebrate, cheer, playStep } from './feedback'
import { number, readNumber } from './ui'

/** Where a goal stands, in words. */
export function useGoal(g: Goal) {
  const { data, today } = useApp(), s = goalState(data, g, today), unit = g.unit ? ` ${g.unit}` : ''
  const pace = s.status === 'done' ? `Completed on ${shortDate(g.doneDay!)}` : s.status === 'reached' ? 'Reached' : s.status === 'late' ? `Was due ${nameDay(g.due, today)}`
    : `${s.status === 'behind' ? 'Behind pace' : 'On track'}. ${number(Math.ceil(Math.abs(s.perWeek) * 10) / 10)}${unit} a week gets you there by ${nameDay(g.due, today)}`
  return { s, unit, pace }
}
export const reached = (x: Stage, unit: string) => `${number(x.target)}${unit} reached on ${shortDate(x.day)}`

export function GoalProgress({ goal: g }: { goal: Goal }) {
  const { s, unit, pace } = useGoal(g), last = g.stages.at(-1)
  return (
    <>
      <p className="goal-value"><strong>{number(s.value)}</strong> of {number(g.target)}{unit}</p>
      <div className="progress-line" role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.portion * 100)}><i style={{ width: `${s.portion * 100}%` }} /></div>
      <p className="goal-pace">{pace}</p>
      {last && <p className="goal-stage">✓ {reached(last, unit)}</p>}
    </>
  )
}
/** Typing the new number, or completing it once it is reached. */
export function GoalActions({ goal: g }: { goal: Goal }) {
  const { today, complete, further } = useApp(), { s } = useGoal(g), [text, setText] = useState('')
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const typed = text.trim(), n = readNumber(typed.replace(/^\+/, ''))
    if (n === null) return
    const value = Math.round((/^[+-]/.test(typed) ? s.value + n : n) * 100) / 100, share = (value - g.from) / (g.target - g.from)
    if (share >= 1 && s.portion < 1) { cheer(e.currentTarget, 3); celebrate(0) } else if (share > s.portion) { playStep(); cheer(e.currentTarget, 1) }
    void logGoal(g.id, today, value, s.fed)
    setText('')
  }
  if (s.status === 'done') return null
  if (s.status === 'reached') return <div className="row"><button className="primary" onClick={e => complete('goals', g.id, e.currentTarget)}>Complete</button><button className="secondary" onClick={() => further(g.id)}>Go further</button></div>
  return <form className="add-line" onSubmit={submit}><input className="text" value={text} onChange={e => setText(e.target.value)} placeholder="New total, or +5" aria-label={`Update ${g.name}`} /><button className="primary">Update</button></form>
}
