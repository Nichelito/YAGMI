import { useState, type FormEvent } from 'react'
import { attachNote, dropItem, goFurther, saveGoal } from './db'
import { addDays, addMonths, feedsNow, goalState, type Goal } from './logic'
import { useApp, type Preset } from './app-context'
import { EmojiPicker } from './EmojiPicker'
import { LookFields } from './LookFields'
import { useExample } from './examples'
import { ItemNotes, NoteField } from './NotePop'
import { DayPicker, LineField, linkOptions, Modal, number, Pick, readLink, readNumber, useSave } from './ui'

const inMonths = (today: string, n: number) => addDays(addMonths(today, n), Number(today.slice(8)) - 1)

export function GoalForm({ goal, preset = {} }: { goal: Goal | null; preset?: Preset }) {
  const { data, today, back, notify } = useApp(), example = useExample('goals')
  const [f, set] = useState({
    name: goal?.name ?? preset.name ?? '', unit: goal?.unit ?? '', from: String(goal?.from ?? 0), target: goal ? String(goal.target) : '', due: goal?.due ?? inMonths(today, 3), visionId: goal?.visionId ?? preset.visionId ?? null,
    override: goal?.override ?? false, icon: goal?.icon ?? '', color: goal?.color ?? '', areaId: goal?.areaId ?? null, note: '',
  })
  const put = (c: Partial<typeof f>) => set(old => ({ ...old, ...c })), a = readNumber(f.from), b = readNumber(f.target), fed = goal && data.habits.filter(h => feedsNow(h, goal.id)), later = !!goal?.stages.length
  const visions = linkOptions(data, `v:${f.visionId}`).filter(o => o.group === 'Visions')
  const problem = (f.from && a === null) || (f.target && b === null) ? 'Start and target need to be numbers.' : a !== null && b !== null && a === b ? 'The target needs to differ from where you start.' : f.due <= today && f.due !== goal?.due ? 'Pick a date after today.' : ''
  const saving = useSave(back)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim() || problem || a === null || b === null) return
    const { note: text, ...rest } = f
    saving(async () => { const link = { table: 'goals' as const, id: await saveGoal(goal, { ...rest, name: f.name.trim(), unit: f.unit.trim(), from: a, target: b }, data.habits, today) }; await attachNote(link, text); preset.then?.(link) })
  }
  const remove = () => { void dropItem('goals', goal!.id, true); notify({ text: `Deleted “${goal!.name}”`, undo: () => void dropItem('goals', goal!.id, false) }) }
  return (
    <Modal value={f} name={f.name.trim() || 'this goal'} onClose={back} className="form-window">
      {() => (
        <form onSubmit={save}>
          <h2>{goal ? 'Edit goal' : 'New goal'}</h2>
          <div className="name-row"><EmojiPicker value={f.icon} onPick={icon => put({ icon })} label="Emoji" optional />
            <label className="field">What do you want to reach?<LineField autoFocus={!goal} required value={f.name} onChange={e => put({ name: e.target.value })} placeholder={example[0]} maxLength={100} /></label></div>
          <fieldset>
            <legend>How will you know?</legend>
            <div className="level-fields">
              <label className="field">Starting at<input className="text" inputMode="decimal" required disabled={later} title={later ? 'Where the last stage ended' : undefined} value={f.from} onChange={e => put({ from: e.target.value })} /></label>
              <label className="field">Target<input className="text" inputMode="decimal" required value={f.target} onChange={e => put({ target: e.target.value })} placeholder={String(example[1])} /></label>
              <label className="field">Unit<LineField value={f.unit} onChange={e => put({ unit: e.target.value })} placeholder={example[2]} maxLength={20} /></label>
            </div>
            {!!fed?.length && f.unit.trim() !== goal!.unit && <p className="hint sub">The new unit also applies to {fed.map(h => `“${h.name}”`).join(', ')}.</p>}
          </fieldset>
          <div className="row"><span className="row-name">By</span><DayPicker label="Date" value={f.due} onPick={due => put({ due })} /></div>
          <fieldset><legend>For which vision?</legend>
            {visions.length ? <Pick label="Vision" none="No vision" value={f.visionId && `v:${f.visionId}`} options={visions} onPick={id => put({ visionId: readLink(id).visionId })} /> : <p className="hint">Add a vision first, then you can link it here.</p>}
            <div className="sub"><LookFields look={f} onChange={put} /></div></fieldset>
          {goal ? <ItemNotes link={{ table: 'goals', id: goal.id }} name={f.name.trim() || 'this goal'} /> : <NoteField name={f.name.trim() || 'this goal'} value={f.note} onChange={text => put({ note: text })} />}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {goal && <button type="button" className="danger" onClick={remove}>Delete goal</button>}
            <button type="button" className="quiet" onClick={back}>Cancel</button><button className="primary" disabled={!!problem}>{goal ? 'Save changes' : 'Add goal'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
/** The next target of a goal that was reached. */
export function FurtherForm({ goal: g }: { goal: Goal }) {
  const { data, today, back, notify } = useApp(), at = goalState(data, g, today), up = g.target >= g.from
  const [f, set] = useState({ target: '', due: inMonths(today, 3) }), n = readNumber(f.target)
  const problem = f.target && n === null ? 'The target needs to be a number.' : n !== null && (up ? n <= at.value : n >= at.value) ? `The target needs to be beyond ${number(at.value)}.` : f.due <= today ? 'Pick a date after today.' : ''
  const saving = useSave(back)
  const save = (e: FormEvent) => { e.preventDefault(); if (n !== null && !problem) saving(async () => { await goFurther(g, { target: n, due: f.due }, at, today); notify({ text: `Next stage: ${number(n)} ${g.unit}`.trim() }) }) }
  return (
    <Modal value={f} name="the next stage" onClose={back} className="form-window">
      {() => (
        <form onSubmit={save}>
          <h2>Go further</h2>
          <p>“{g.name}” stands at <b>{number(at.value)} {g.unit}</b>. That stays in its history, and you go on from there.</p>
          <div className="row"><label className="field">Next target<input className="text" autoFocus required inputMode="decimal" value={f.target} placeholder={`Beyond ${number(at.value)}`} onChange={e => set({ ...f, target: e.target.value })} /></label></div>
          <div className="row"><span className="row-name">By</span><DayPicker label="Date" value={f.due} onPick={due => set({ ...f, due })} /></div>
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions"><button type="button" className="quiet" onClick={back}>Cancel</button><button className="primary" disabled={!!problem}>Go further</button></div>
        </form>
      )}
    </Modal>
  )
}
