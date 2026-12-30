import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addGoal, editGoal, logGoal } from './db'
import { addDays, goalState, nameDay, type Goal } from './logic'
import { useApp } from './app-context'
import { celebrate, cheer, playStep } from './feedback'
import { AreaChoice, count, DayPicker, number, readNumber } from './ui'

function GoalDialog({ goal, close, extend = false }: { goal: Goal | null; close: () => void; extend?: boolean }) {
  const { data, today, notify } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(goal?.name ?? '')
  const [unit, setUnit] = useState(goal?.unit ?? '')
  const [from, setFrom] = useState(String(goal?.from ?? 0))
  const [target, setTarget] = useState(goal && !extend ? String(goal.target) : '')
  const [due, setDue] = useState(goal && !extend ? goal.due : addDays(today, 90))
  const [areaId, setAreaId] = useState(goal?.areaId ?? null)
  const [dream, setDream] = useState(goal?.dream ?? '')
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  const a = readNumber(from), b = readNumber(target)
  const problem = (from && a === null) || (target && b === null) ? 'Start and target need to be numbers.' : a !== null && b !== null && a === b ? 'The target needs to differ from where you start.' : due <= today && due !== goal?.due ? 'Pick a date after today.' : ''
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || problem || a === null || b === null) return
    const fields = { name: name.trim(), unit: unit.trim(), from: a, target: b, due, areaId, dream: dream.trim() }
    void (goal ? editGoal(goal.id, fields) : addGoal({ ...fields, createdDay: today }))
    close()
  }
  const remove = () => {
    void editGoal(goal!.id, { deleted: true })
    notify({ text: `Deleted “${goal!.name}”`, undo: () => void editGoal(goal!.id, { deleted: false }) })
    close()
  }
  const dreams = [...new Set(data.goals.map(g => g.dream).filter(Boolean))]
  return (
    <dialog ref={ref} onClose={close} aria-labelledby="goal-title">
      <form onSubmit={save}>
        <h2 id="goal-title">{extend ? 'Go further' : goal ? 'Edit goal' : 'New goal'}</h2>
        <label className="field">What do you want to reach?<input className="text" autoFocus={!extend} required value={name} onChange={e => setName(e.target.value)} placeholder="Grow my newsletter" maxLength={100} /></label>
        <fieldset>
          <legend>How will you know?</legend>
          <div className="level-fields">
            <label className="field">Starting at<input className="text" inputMode="decimal" required value={from} onChange={e => setFrom(e.target.value)} /></label>
            <label className="field">Target<input className="text" autoFocus={extend} inputMode="decimal" required value={target} onChange={e => setTarget(e.target.value)} placeholder={extend ? `Above ${number(goal!.target)}` : '1000'} /></label>
            <label className="field">Unit<input className="text" value={unit} onChange={e => setUnit(e.target.value)} placeholder="subscribers" maxLength={20} /></label>
          </div>
        </fieldset>
        <div className="row"><span className="row-name">By when</span><DayPicker label="By when" value={due} onPick={setDue} /></div>
        <fieldset><legend>Area</legend><AreaChoice areas={data.areas} value={areaId} onPick={setAreaId} /></fieldset>
        <div className="field">
          <label htmlFor="dream">Which dream is it part of?</label>
          <input id="dream" className="text" value={dream} onChange={e => setDream(e.target.value)} placeholder="Live from my own work" maxLength={100} />
          {dreams.length > 0 && <div className="choice">{dreams.map(d => <button type="button" key={d} aria-pressed={d === dream} onClick={() => setDream(d)}>{d}</button>)}</div>}
        </div>
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="dialog-actions">
          {goal && !extend && <button type="button" className="danger" onClick={remove}>Delete goal</button>}
          <button type="button" className="quiet" onClick={close}>Cancel</button>
          <button className="primary" disabled={!!problem}>{extend ? 'Set new target' : goal ? 'Save changes' : 'Add goal'}</button>
        </div>
      </form>
    </dialog>
  )
}

function GoalCard({ goal: g, onEdit, onExtend }: { goal: Goal; onEdit: () => void; onExtend: () => void }) {
  const { data, today } = useApp()
  const [text, setText] = useState('')
  const s = goalState(g, data.goalLogs, today), area = data.areas.find(a => a.id === g.areaId)
  const linked = data.tasks.filter(t => t.goalId === g.id && !t.projectId), done = linked.filter(t => t.doneDay).length
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const typed = text.trim(), n = readNumber(typed.replace(/^\+/, ''))
    if (n === null) return
    const value = Math.round((/^[+-]/.test(typed) ? s.value + n : n) * 100) / 100
    const next = goalState(g, [...data.goalLogs.filter(l => l.goalId !== g.id || l.day !== today), { id: '', goalId: g.id, day: today, value, updatedAt: 0, deleted: false }], today)
    if (next.status === 'reached' && s.status !== 'reached') { cheer(e.currentTarget, 3); celebrate(0) } else if (next.portion > s.portion) { playStep(); cheer(e.currentTarget, 1) }
    void logGoal(g.id, today, value)
    setText('')
  }
  const unit = g.unit ? ` ${g.unit}` : ''
  const pace = s.status === 'reached' ? 'Reached' : s.status === 'late' ? `Was due ${nameDay(g.due, today)}`
    : `${s.status === 'behind' ? 'Behind pace' : 'On track'}. ${number(Math.ceil(s.perWeek * 10) / 10)}${unit} a week gets you there by ${nameDay(g.due, today)}`
  return (
    <section className="goal" data-status={s.status}>
      <div className="section-head"><h3>{area?.icon} {g.name}</h3><button className="quiet" aria-label={`Edit ${g.name}`} onClick={onEdit}>Edit</button></div>
      <p className="goal-value"><strong>{number(s.value)}</strong> of {number(g.target)}{unit}</p>
      <div className="progress-line" role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.portion * 100)}><i style={{ width: `${s.portion * 100}%` }} /></div>
      <p className="goal-pace">{pace}</p>
      {linked.length > 0 && <p className="hint">{done} of {count(linked.length, 'linked task')} done</p>}
      {s.status === 'reached' ? <button className="primary" onClick={onExtend}>Go further</button> : (
        <form className="add-line" onSubmit={submit}><input className="text" inputMode="text" value={text} onChange={e => setText(e.target.value)} placeholder="New total, or +5" aria-label={`Update ${g.name}`} /><button className="primary">Update</button></form>
      )}
    </section>
  )
}

export function Goals() {
  const { goals } = useApp().data
  const [dialog, setDialog] = useState<{ id: string | null; extend?: boolean } | null>(null)
  const dreams = [...new Set(goals.map(g => g.dream))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b))
  const goal = goals.find(g => g.id === dialog?.id) ?? null
  return (
    <>
      <div className="page-head"><h1>Goals</h1><button className="primary" onClick={() => setDialog({ id: null })}>Add goal</button></div>
      {goals.length === 0 && <p>A goal has a number to reach and a date. Update the number as you go, and you will see if you are on pace.</p>}
      {dreams.map(d => (
        <section key={d} className="dream">
          {(d || dreams.length > 1) && <h2>{d || 'Other goals'}</h2>}
          <div className="projects">{goals.filter(g => g.dream === d).map(g => <GoalCard key={g.id} goal={g} onEdit={() => setDialog({ id: g.id })} onExtend={() => setDialog({ id: g.id, extend: true })} />)}</div>
        </section>
      ))}
      {dialog && (dialog.id === null || goal) && <GoalDialog goal={goal} extend={dialog.extend} close={() => setDialog(null)} />}
    </>
  )
}
