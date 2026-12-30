import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addHabit, arrangeHabits, editHabit } from './db'
import type { Area, Habit, Schedule } from './logic'
import { LEVEL_NAMES } from './HabitBoard'
import { IconPicker } from './IconPicker'
import type { Notice } from './App'

const COLORS = ['Blue', 'Teal', 'Orange', 'Pink', 'Violet', 'Green']
const WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']] as const
const KINDS = [['days', 'On chosen days'], ['week', 'Days per week'], ['month', 'Days per month']] as const

export function HabitDialog({ habit, habits, areas, today, notify, close }: {
  habit: Habit | null; habits: Habit[]; areas: Area[]; today: string; notify: (n: Notice) => void; close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const s = habit?.schedule
  const [name, setName] = useState(habit?.name ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? '')
  const [color, setColor] = useState(habit?.color ?? habits.length % 6)
  const [areaId, setAreaId] = useState(habit?.areaId ?? '')
  const [kind, setKind] = useState<Schedule['kind']>(s?.kind ?? 'days')
  const [days, setDays] = useState<number[]>(s?.kind === 'days' ? s.days : [0, 1, 2, 3, 4, 5, 6])
  const [times, setTimes] = useState({ week: s?.kind === 'week' ? s.times : 3, month: s?.kind === 'month' ? s.times : 10 })
  const [leveled, setLeveled] = useState(!!habit?.levels)
  const [unit, setUnit] = useState(habit?.levels?.unit ?? '')
  const [amounts, setAmounts] = useState((habit?.levels?.amounts ?? ['', '', '']).map(String))
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])

  const [min, target, bonus] = amounts.map(Number)
  const filled = amounts.every(a => a.trim() !== '')
  const problem = kind === 'days' && !days.length ? 'Pick at least one day.'
    : leveled && filled && !(min > 0 && min < target && target < bonus) ? 'Each level needs to be higher than the one before.' : ''

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || problem || (leveled && !filled)) return
    const fields = {
      name: name.trim(), icon, color, areaId: areaId || null,
      schedule: kind === 'days' ? { kind, days } : { kind, times: times[kind] },
      levels: leveled ? { unit: unit.trim(), amounts: [min, target, bonus] as [number, number, number] } : null,
    }
    void (habit ? editHabit(habit.id, fields) : addHabit({ ...fields, createdDay: today, order: Math.max(-1, ...habits.map(h => h.order)) + 1 }))
    close()
  }
  const remove = () => {
    void editHabit(habit!.id, { deleted: true })
    notify({ text: `Deleted “${habit!.name}”`, undo: () => void editHabit(habit!.id, { deleted: false }) })
    close()
  }
  const siblings = habit ? habits.filter(h => h.areaId === habit.areaId) : []
  const at = siblings.findIndex(h => h.id === habit?.id)
  const move = (by: number) => {
    const list = [...habits], a = list.findIndex(h => h.id === habit!.id), b = list.findIndex(h => h.id === siblings[at + by].id);
    [list[a], list[b]] = [list[b], list[a]]
    void arrangeHabits(list.map(h => ({ id: h.id, areaId: h.areaId })))
  }

  return (
    <dialog ref={ref} onClose={close} aria-labelledby="habit-title">
      <form onSubmit={save}>
        <h2 id="habit-title">{habit ? 'Edit habit' : 'New habit'}</h2>
        <div className="name-row">
          <IconPicker value={icon} onPick={setIcon} label="Icon" optional />
          <label className="field">Name
            <input className="text" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Workout" maxLength={60} required />
          </label>
        </div>

        <fieldset>
          <legend>Area</legend>
          <div className="picks">
            {[...areas, { id: '', name: 'None', icon: '' }].map(a => (
              <label key={a.id}><input type="radio" name="area" checked={areaId === a.id} onChange={() => setAreaId(a.id)} /><span>{a.icon} {a.name}</span></label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>How often</legend>
          <div className="picks">
            {KINDS.map(([k, label]) => (
              <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><span>{label}</span></label>
            ))}
          </div>
          {kind === 'days' ? (
            <div className="picks sub">
              {WEEK.map(([d, label]) => (
                <label key={d}>
                  <input type="checkbox" checked={days.includes(d)} onChange={() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          ) : (
            <label className="times sub">
              <input className="text" type="number" min={1} max={kind === 'week' ? 7 : 28} required value={times[kind] || ''} onChange={e => setTimes({ ...times, [kind]: Math.round(Number(e.target.value)) })} />
              {times[kind] === 1 ? 'day' : 'days'} a {kind}, whichever suits you
            </label>
          )}
        </fieldset>

        <fieldset>
          <label className="switch"><input type="checkbox" checked={leveled} onChange={e => setLeveled(e.target.checked)} />Three levels, depending on how the day goes</label>
          {leveled && (
            <div className="level-fields sub">
              {([1, 2, 3] as const).map(l => (
                <label className="field" key={l}>{LEVEL_NAMES[l]}
                  <input className="text" type="number" min={0} step="any" required placeholder={['6', '12', '15'][l - 1]} value={amounts[l - 1]} onChange={e => setAmounts(amounts.map((a, i) => (i === l - 1 ? e.target.value : a)))} />
                </label>
              ))}
              <label className="field">Unit
                <input className="text" value={unit} onChange={e => setUnit(e.target.value)} placeholder="sets" maxLength={20} />
              </label>
            </div>
          )}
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
        {siblings.length > 1 && (
          <div className="move">
            <button type="button" className="quiet" disabled={at < 1} onClick={() => move(-1)}>Move earlier</button>
            <button type="button" className="quiet" disabled={at === siblings.length - 1} onClick={() => move(1)}>Move later</button>
          </div>
        )}
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="dialog-actions">
          {habit && <button type="button" className="danger" onClick={remove}>Delete habit</button>}
          <button type="button" className="quiet" onClick={close}>Cancel</button>
          <button className="primary" disabled={!!problem}>{habit ? 'Save changes' : 'Add habit'}</button>
        </div>
      </form>
    </dialog>
  )
}
