import { useState, type FormEvent } from 'react'
import { completeGoal, connectHabit, editGoal, goFurther, logGoal, reopenGoal, saveGoal } from './db'
import { addDays, addMonths, feedsNow, goalState, lookOf, nameDay, shortDate, visionOf, type Goal } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { celebrate, cheer, playStep } from './feedback'
import { Filters, passes, useFilter } from './Filters'
import { LookFields } from './LookFields'
import { count, DayPicker, linkId, linkOptions, Modal, number, Pick, readNumber } from './ui'

function GoalDialog({ goal, further = false, visionId = null, close }: { goal: Goal | null; further?: boolean; visionId?: string | null; close: () => void }) {
  const { data, today, notify } = useApp(), at = goal && goalState(data, goal, today).value
  const [f, set] = useState({
    name: goal?.name ?? '', unit: goal?.unit ?? '', from: String(further ? at : (goal?.from ?? 0)), target: goal && !further ? String(goal.target) : '', due: goal && !further ? goal.due : addDays(addMonths(today, 3), Number(today.slice(8)) - 1),
    visionId: goal?.visionId ?? visionId, override: goal?.override ?? false, icon: goal?.icon ?? '', color: goal?.color ?? '', areaId: goal?.areaId ?? null,
  })
  const put = (c: Partial<typeof f>) => set(old => ({ ...old, ...c })), a = readNumber(f.from), b = readNumber(f.target), fed = goal && data.habits.filter(h => feedsNow(h, goal.id))
  const problem = (f.from && a === null) || (f.target && b === null) ? 'Start and target need to be numbers.' : a !== null && b !== null && a === b ? 'The target needs to differ from where you start.' : f.due <= today && f.due !== goal?.due ? 'Pick a date after today.' : ''
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim() || problem || a === null || b === null) return
    const fields = { ...f, name: f.name.trim(), unit: f.unit.trim(), from: a, target: b }
    void (further && goal ? goFurther(goal, fields, at!, data, today) : saveGoal(goal, fields, data.habits, today))
    close()
  }
  const remove = () => {
    void editGoal(goal!.id, { deleted: true })
    notify({ text: `Deleted “${goal!.name}”`, undo: () => void editGoal(goal!.id, { deleted: false }) })
    close()
  }
  return (
    <Modal value={f} name={f.name.trim() || 'this goal'} onClose={close}>
      {() => (
        <form onSubmit={save}>
          <h2>{further ? 'Go further' : goal ? 'Edit goal' : 'New goal'}</h2>
          {further && <p className="hint">This completes “{goal!.name}” at {number(at!)} {goal!.unit} and starts a new goal from there. Its habits and unfinished work move along.</p>}
          <label className="field">What do you want to reach?<input className="text" autoFocus={!further} required value={f.name} onChange={e => put({ name: e.target.value })} placeholder="Grow my newsletter" maxLength={100} /></label>
          <fieldset>
            <legend>How will you know?</legend>
            <div className="level-fields">
              <label className="field">Starting at<input className="text" inputMode="decimal" required disabled={further} value={f.from} onChange={e => put({ from: e.target.value })} /></label>
              <label className="field">Target<input className="text" autoFocus={further} inputMode="decimal" required value={f.target} onChange={e => put({ target: e.target.value })} placeholder={further ? `Beyond ${number(at!)}` : '1000'} /></label>
              <label className="field">Unit<input className="text" value={f.unit} onChange={e => put({ unit: e.target.value })} placeholder="subscribers" maxLength={20} /></label>
            </div>
            {!!fed?.length && f.unit.trim() !== goal!.unit && <p className="hint sub">{fed.map(h => h.name).join(', ')} will use this unit too.</p>}
          </fieldset>
          <div className="row"><span className="row-name">By when</span><DayPicker label="By when" value={f.due} onPick={due => put({ due })} /></div>
          {data.visions.length > 0 && <fieldset><legend>Which vision is it part of?</legend><Pick label="Vision" none="No vision" value={linkId({ visionId: f.visionId, goalId: null })} options={linkOptions(data).filter(o => o.group === 'Visions')} onPick={v => put({ visionId: v?.slice(2) ?? null })} /></fieldset>}
          <fieldset>{!f.visionId && <legend>Emoji, area and colour</legend>}<LookFields look={f} ownColor onChange={put} /></fieldset>
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {goal && !further && <button type="button" className="danger" onClick={remove}>Delete goal</button>}
            <button type="button" className="quiet" onClick={close}>Cancel</button>
            <button className="primary" disabled={!!problem}>{further ? 'Start new goal' : goal ? 'Save changes' : 'Add goal'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function GoalCard({ goal: g, onEdit, onFurther }: { goal: Goal; onEdit: () => void; onFurther: () => void }) {
  const { data, today, go, notify } = useApp()
  const [text, setText] = useState('')
  const s = goalState(data, g, today), look = lookOf(data, g), area = data.areas.find(a => a.id === look.areaId), unit = g.unit ? ` ${g.unit}` : ''
  const linked = data.tasks.filter(t => t.goalId === g.id && !t.persistent), done = linked.filter(t => t.doneDay).length, habits = data.habits.filter(h => h.goalId === g.id)
  const complete = (from: Element) => { cheer(from, 3); celebrate(0); void completeGoal(g, s.value, today); notify({ text: `Completed “${g.name}”`, undo: () => void reopenGoal(g) }) }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const typed = text.trim(), n = readNumber(typed.replace(/^\+/, ''))
    if (n === null) return
    const value = Math.round((/^[+-]/.test(typed) ? s.value + n : n) * 100) / 100, share = (value - g.from) / (g.target - g.from)
    if (share >= 1 && s.portion < 1) { cheer(e.currentTarget, 3); celebrate(0) } else if (share > s.portion) { playStep(); cheer(e.currentTarget, 1) }
    void logGoal(g.id, today, value, s.fed)
    setText('')
  }
  const pace = s.status === 'done' ? `Completed on ${shortDate(g.doneDay!)}` : s.status === 'reached' ? 'Reached' : s.status === 'late' ? `Was due ${nameDay(g.due, today)}`
    : `${s.status === 'behind' ? 'Behind pace' : 'On track'}. ${number(Math.ceil(s.perWeek * 10) / 10)}${unit} a week gets you there by ${nameDay(g.due, today)}`
  return (
    <section className="goal card" style={paint(look.color)} data-status={s.status} data-linked>
      <div className="section-head"><h3>{look.icon || area?.icon} {g.name}</h3><button className="quiet" aria-label={`Edit ${g.name}`} onClick={onEdit}>Edit</button></div>
      <p className="goal-value"><strong>{number(s.value)}</strong> of {number(g.target)}{unit}</p>
      <div className="progress-line" role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.portion * 100)}><i style={{ width: `${s.portion * 100}%` }} /></div>
      <p className="goal-pace">{pace}</p>
      {s.status !== 'done' && (
        <div className="fed">
          {habits.map(h => <button key={h.id} className="tag" title={feedsNow(h, g.id) ? 'Counts towards this goal' : 'Linked'} onClick={() => go('habits')}>{feedsNow(h, g.id) ? '⤴ ' : ''}{h.icon} {h.name}</button>)}
          {data.habits.some(h => !feedsNow(h, g.id)) && <Pick label="Let a habit count towards this goal" none="+ Feed with a habit" value={null} options={data.habits.filter(h => !feedsNow(h, g.id)).map(h => ({ id: h.id, name: h.name, icon: h.icon }))}
            onPick={id => { const h = data.habits.find(x => x.id === id); if (h) { void connectHabit(h, g, today); notify({ text: `“${h.name}” now counts towards “${g.name}”` }) } }} />}
        </div>
      )}
      {linked.length > 0 && <p className="hint">{done} of {count(linked.length, 'linked task')} done</p>}
      {s.status === 'done' ? <button className="quiet" onClick={() => void reopenGoal(g)}>Reopen</button>
        : s.status === 'reached' ? <div className="row"><button className="primary" onClick={e => complete(e.currentTarget)}>Complete</button><button className="secondary" onClick={onFurther}>Go further</button></div>
        : <form className="add-line" onSubmit={submit}><input className="text" value={text} onChange={e => setText(e.target.value)} placeholder="New total, or +5" aria-label={`Update ${g.name}`} /><button className="primary">Update</button></form>}
    </section>
  )
}

export function Goals() {
  const { data } = useApp(), { goals, visions } = data, [filter] = useFilter('goals')
  const [dialog, setDialog] = useState<{ id: string | null; further?: boolean } | null>(null)
  const goal = goals.find(g => g.id === dialog?.id) ?? null, list = goals.filter(g => passes(data, g, filter)).sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay))
  const groups = [...visions.map(v => ({ id: v.id, name: `${v.icon} ${v.name}` })), { id: null, name: 'Other goals' }].map(v => ({ ...v, goals: list.filter(g => (visionOf(data, g)?.id ?? null) === v.id) })).filter(v => v.goals.length)
  return (
    <>
      <div className="page-head"><h1>Goals</h1><button className="primary" onClick={() => setDialog({ id: null })}>Add goal</button></div>
      {goals.length === 0 ? <p>A goal has a number to reach and a date. Update the number as you go, or let a habit do it, and you will see if you are on pace.</p> : <div className="filter-bar"><Filters page="goals" goals={false} finished="Show completed" /></div>}
      {goals.length > 0 && !list.length && <p className="hint">No goals match.</p>}
      {groups.map(v => (
        <section key={v.id} className="dream">
          {(v.id || groups.length > 1) && <h2>{v.name}</h2>}
          <div className="cards">{v.goals.map(g => <GoalCard key={g.id} goal={g} onEdit={() => setDialog({ id: g.id })} onFurther={() => setDialog({ id: g.id, further: true })} />)}</div>
        </section>
      ))}
      {dialog && (dialog.id === null || goal) && <GoalDialog goal={goal} further={dialog.further} close={() => setDialog(null)} />}
    </>
  )
}
