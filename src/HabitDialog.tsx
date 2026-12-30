import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addHabit, editHabit } from './db'
import type { Habit } from './logic'
import type { Notice } from './App'

const COLORS = ['Blue', 'Teal', 'Orange', 'Pink', 'Violet', 'Green']
const WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']] as const

export function HabitDialog({ habit, nextColor, today, notify, close }: {
  habit: Habit | null; nextColor: number; today: string; notify: (n: Notice) => void; close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(habit?.name ?? '')
  const [color, setColor] = useState(habit?.color ?? nextColor)
  const [days, setDays] = useState<number[]>(habit?.days ?? [0, 1, 2, 3, 4, 5, 6])
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !days.length) return
    void (habit ? editHabit(habit.id, { name: name.trim(), color, days }) : addHabit({ name: name.trim(), color, days, createdDay: today }))
    close()
  }
  const remove = () => {
    void editHabit(habit!.id, { deleted: true })
    notify({ text: `Deleted “${habit!.name}”`, undo: () => void editHabit(habit!.id, { deleted: false }) })
    close()
  }

  return (
    <dialog ref={ref} onClose={close} aria-labelledby="habit-title">
      <form onSubmit={save}>
        <h2 id="habit-title">{habit ? 'Edit habit' : 'New habit'}</h2>
        <label className="field">Name
          <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Read 10 pages" maxLength={60} required />
        </label>
        <fieldset>
          <legend>Days</legend>
          <div className="day-picks">
            {WEEK.map(([d, label]) => (
              <label key={d}>
                <input type="checkbox" checked={days.includes(d)} onChange={() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {!days.length && <p className="hint">Pick at least one day.</p>}
        </fieldset>
        <fieldset>
          <legend>Colour</legend>
          <div className="color-picks">
            {COLORS.map((c, i) => (
              <label key={c} data-color={i} title={c}>
                <input type="radio" name="color" aria-label={c} checked={color === i} onChange={() => setColor(i)} />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="dialog-actions">
          {habit && <button type="button" className="danger" onClick={remove}>Delete habit</button>}
          <button type="button" className="quiet" onClick={close}>Cancel</button>
          <button className="primary" disabled={!days.length}>{habit ? 'Save changes' : 'Add habit'}</button>
        </div>
      </form>
    </dialog>
  )
}
