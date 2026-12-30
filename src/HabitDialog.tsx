import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addHabit, arrangeHabits, editHabit } from './db'
import type { Habit, Schedule } from './logic'
import { useApp } from './app-context'
import { EmojiPicker } from './EmojiPicker'
import { AreaChoice, Choice, readNumber } from './ui'

const COLORS = ['Blue', 'Teal', 'Orange', 'Pink', 'Violet', 'Green']
const WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']] as const
const KINDS = [['days', 'On chosen days'], ['week', 'Days per week'], ['month', 'Days per month']] as const

export function HabitDialog({ habit, close }: { habit: Habit | null; close: () => void }) {
  const { data: { habits, areas }, today, notify } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const s = habit?.schedule
  const [name, setName] = useState(habit?.name ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? '')
  const [color, setColor] = useState(habit?.color ?? habits.length % 6)
  const [areaId, setAreaId] = useState(habit?.areaId ?? null)
  const [kind, setKind] = useState<Schedule['kind']>(s?.kind ?? 'days')
  const [days, setDays] = useState<number[]>(s?.kind === 'days' ? s.days : [0, 1, 2, 3, 4, 5, 6])
  const [times, setTimes] = useState({ week: s?.kind === 'week' ? s.times : 3, month: s?.kind === 'month' ? s.times : 10 })
  const m = habit?.measure
  const [measured, setMeasured] = useState(!!m)
  const [unit, setUnit] = useState(m?.unit ?? '')
  const [target, setTarget] = useState(String(m?.target ?? ''))
  const [leveled, setLeveled] = useState(!!m?.levels)
  const [min, setMin] = useState(String(m?.levels?.min ?? ''))
  const [bonus, setBonus] = useState(String(m?.levels?.bonus ?? ''))
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])

  const t = readNumber(target), lo = readNumber(min), hi = readNumber(bonus)
  const problem = kind === 'days' && !days.length ? 'Pick at least one day.'
    : measured && target && !(t && t > 0) ? 'The target needs to be a number above zero.'
    : measured && leveled && min && bonus && !(lo && t && hi && lo > 0 && lo < t && t < hi) ? 'Minimum, target and bonus need to go up.' : ''

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || problem) return
    const fields = {
      name: name.trim(), icon, color, areaId,
      schedule: kind === 'days' ? { kind, days } : { kind, times: times[kind] },
      measure: measured ? { unit: unit.trim(), target: t!, levels: leveled ? { min: lo!, bonus: hi! } : null } : null,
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
          <EmojiPicker value={icon} onPick={setIcon} label="Icon" optional />
          <label className="field">Name
            <input className="text" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Workout" maxLength={60} required />
          </label>
        </div>

        <fieldset>
          <legend>Area</legend>
          <AreaChoice areas={areas} value={areaId} onPick={setAreaId} />
        </fieldset>

        <fieldset>
          <legend>How often</legend>
          <Choice label="How often" value={kind} options={KINDS} onPick={setKind} />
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
            <label className="times-field sub">
              <input className="text" type="number" min={1} max={kind === 'week' ? 7 : 28} required value={times[kind] || ''} onChange={e => setTimes({ ...times, [kind]: Math.round(Number(e.target.value)) })} />
              {times[kind] === 1 ? 'day' : 'days'} a {kind}, whichever suits you
            </label>
          )}
        </fieldset>

        <fieldset>
          <label className="switch"><input type="checkbox" checked={measured} onChange={e => setMeasured(e.target.checked)} />Count an amount</label>
          {measured && (
            <>
              <div className="level-fields sub">
                {leveled && <label className="field">Minimum<input className="text" inputMode="decimal" required placeholder="20" value={min} onChange={e => setMin(e.target.value)} /></label>}
                <label className="field">Target<input className="text" inputMode="decimal" required placeholder="30" value={target} onChange={e => setTarget(e.target.value)} /></label>
                {leveled && <label className="field">Bonus<input className="text" inputMode="decimal" required placeholder="40" value={bonus} onChange={e => setBonus(e.target.value)} /></label>}
                <label className="field">Unit<input className="text" value={unit} onChange={e => setUnit(e.target.value)} placeholder="pages" maxLength={20} /></label>
              </div>
              <label className="switch sub"><input type="checkbox" checked={leveled} onChange={e => setLeveled(e.target.checked)} />Add a minimum and a bonus</label>
            </>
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
