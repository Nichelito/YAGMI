import { useState, type FormEvent } from 'react'
import { attachNote, deleteHabit, restoreHabit, saveHabit, type HabitFields } from './db'
import { anchorFor, feedsNow, firstWeekday, ruleNow, MOMENTS, total, weekday, type Every, type Habit } from './logic'
import { useApp, type Preset } from './app-context'
import { EmojiPicker } from './EmojiPicker'
import { LookFields } from './LookFields'
import { useExample } from './examples'
import { ItemNotes, NoteField } from './NotePop'
import { Check, Choice, Choices, LineField, linkId, linkOptions, Modal, Pick, readLink, readNumber, useSave, weekdayOptions } from './ui'

const KINDS = [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['every', 'Every few days']] as const
const ALL = [0, 1, 2, 3, 4, 5, 6]

export function HabitForm({ habit, preset = {} }: { habit: Habit | null; preset?: Preset }) {
  const { data, today, own, notify, back: close } = useApp(), example = useExample('habits'), order = Math.max(-1, ...data.habits.map(h => h.order)) + 1
  const rule = habit && ruleNow(habit), e = rule?.every, m = rule?.measure
  const [f, set] = useState({
    name: habit?.name ?? preset.name ?? '', icon: habit?.icon ?? '', color: habit?.color ?? '', areaId: habit?.areaId ?? null, visionId: habit?.visionId ?? preset.visionId ?? null, goalId: habit?.goalId ?? preset.goalId ?? null, override: habit?.override ?? false,
    moment: habit?.moment ?? ('any' as Habit['moment']), must: rule?.must ?? true, kind: e?.kind ?? ('day' as Every['kind']),
    dayDays: e?.kind === 'day' ? e.days : ALL, weekDays: e?.kind === 'week' ? e.days : [weekday(today)], monthBy: e?.kind === 'month' && e.dates ? 'dates' : 'days',
    monthDays: e?.kind === 'month' && e.days ? e.days : ALL, dates: e?.kind === 'month' && e.dates ? e.dates : [1],
    // Empty means: once for every chosen day.
    weekTimes: e?.kind === 'week' && e.times !== e.days.length ? String(e.times) : '', monthTimes: e?.kind === 'month' ? String(e.times) : '1', n: e?.kind === 'every' ? String(e.n) : '7',
    measured: !!m, unit: m?.unit ?? '', target: String(m?.target ?? ''), leveled: !!m?.levels, min: String(m?.levels?.min ?? ''), bonus: String(m?.levels?.bonus ?? ''), per: m?.per ?? ('time' as 'time' | 'total'),
    feeding: !!habit && feedsNow(habit, habit.goalId), note: '',
  })
  const put = (c: Partial<typeof f>) => set(old => ({ ...old, ...c }))
  const goal = data.goals.find(g => g.id === f.goalId), feeding = f.feeding && !!goal, unit = feeding ? goal.unit : f.unit.trim()
  const period = f.kind === 'week' || f.kind === 'month', sums = f.measured && period && f.per === 'total'

  const t = readNumber(f.target), lo = readNumber(f.min), hi = readNumber(f.bonus), n = readNumber(f.n), days = f.kind === 'day' ? f.dayDays : f.kind === 'week' ? f.weekDays : f.monthBy === 'days' ? f.monthDays : f.dates
  const most = f.kind === 'week' ? f.weekDays.length : f.monthBy === 'dates' ? f.dates.length : 31
  const typed = readNumber(f.kind === 'week' ? f.weekTimes : f.monthTimes), times = typed ?? (f.kind === 'week' ? f.weekDays.length : f.monthBy === 'dates' ? f.dates.length : 1)
  const problem = f.kind !== 'every' && !days.length ? 'Pick at least one day.'
    : f.kind === 'every' && !(n && Number.isInteger(n) && n >= 1 && n <= 3650) ? 'Give a whole number of days.'
    : period && !sums && !(Number.isInteger(times) && times >= 1 && times <= most) ? `With these days, it can be needed 1 to ${most} times.`
    : f.measured && f.target && !(t && t > 0) ? 'The target needs to be a number above zero.'
    : f.measured && f.leveled && f.min && f.bonus && !(lo && t && hi && lo > 0 && lo < t && t < hi) ? 'Commit, target and bonus need to go up.' : ''

  const saving = useSave(close)
  const save = (ev: FormEvent) => {
    ev.preventDefault()
    if (!f.name.trim() || problem) return
    const sorted = (l: number[]) => [...l].sort((a, b) => a - b), need = sums ? 1 : times
    const every: Every = f.kind === 'day' ? { kind: 'day', days: sorted(f.dayDays) } : f.kind === 'week' ? { kind: 'week', days: sorted(f.weekDays), times: need, anchor: anchorFor(f.weekDays, firstWeekday()) }
      : f.kind === 'month' ? { kind: 'month', days: f.monthBy === 'days' ? sorted(f.monthDays) : null, dates: f.monthBy === 'dates' ? sorted(f.dates) : null, times: need } : { kind: 'every', n: n! }
    const fields: HabitFields = {
      name: f.name.trim(), icon: f.icon, color: f.color, areaId: f.areaId, visionId: f.visionId, goalId: f.goalId, override: f.override, moment: f.moment, must: f.must, every, feeding,
      measure: f.measured ? { unit, target: t!, levels: f.leveled ? { min: lo!, bonus: hi! } : null, per: f.per } : null,
    }
    saving(async () => { const link = { table: 'habits' as const, id: await saveHabit(habit, fields, today, order) }; await attachNote(link, f.note); preset.then?.(link) })
  }
  const remove = () => {
    void deleteHabit(habit!, today)
    notify({ text: `Deleted “${habit!.name}”. Its past stays in your history.`, undo: () => void restoreHabit(habit!) })
  }
  const linked = !!(f.goalId || f.visionId), was = habit && m && m.unit !== unit ? total(habit, own(habit)) : null
  const preset0 = !!(preset.goalId || preset.visionId), extras = preset0 || !!habit && (habit.moment !== 'any' || linked || !!m || !!habit.areaId || !!habit.color)

  return (
    <Modal value={f} name={f.name.trim() || 'this habit'} onClose={close} className="form-window">
      {() => (
        <form onSubmit={save}>
          <h2>{habit ? 'Edit habit' : 'New habit'}</h2>
          <div className="name-row">
            <EmojiPicker value={f.icon} onPick={icon => put({ icon })} label="Emoji" optional />
            <label className="field">Name<LineField autoFocus={!habit} value={f.name} onChange={ev => put({ name: ev.target.value })} placeholder={example} maxLength={60} required /></label>
          </div>
          <div>
            <Choice label="Importance" value={f.must ? 1 : 0} onPick={v => put({ must: !!v })} options={[[1, 'Must'], [0, 'Nice-to']]} />
            <p className="hint">{f.must ? 'Counts towards your day and your momentum, and costs a little when missed.' : 'An extra. It can only add, and never counts against you.'}</p>
          </div>
          <fieldset>
            <legend>How often</legend>
            <Choice label="How often" value={f.kind} options={KINDS} onPick={kind => put({ kind })} />
            {f.kind === 'day' && <div className="sub"><Choices label="Days" value={f.dayDays} options={weekdayOptions()} onPick={dayDays => put({ dayDays })} /></div>}
            {f.kind === 'week' && <div className="sub"><p className="hint">Show it on</p><Choices label="Days" value={f.weekDays} options={weekdayOptions()} onPick={weekDays => put({ weekDays })} /></div>}
            {f.kind === 'month' && (
              <div className="sub">
                <div className="row"><span className="hint">Show it on</span><Choice label="Days or dates" value={f.monthBy} options={[['days', 'Weekdays'], ['dates', 'Dates']]} onPick={monthBy => put({ monthBy, monthTimes: monthBy === 'dates' ? '' : '1' })} /></div>
                <div className={`sub ${f.monthBy}`}>
                  {f.monthBy === 'days' ? <Choices label="Days" value={f.monthDays} options={weekdayOptions()} onPick={monthDays => put({ monthDays })} />
                    : <Choices label="Dates" value={f.dates} options={Array.from({ length: 31 }, (_, i) => [i + 1, i + 1] as const)} onPick={dates => put({ dates })} />}
                </div>
              </div>
            )}
            {period && !sums && (
              <label className="times-field sub">
                <input className="text" inputMode="numeric" aria-label="Times needed" value={f.kind === 'week' ? f.weekTimes : f.monthTimes} placeholder={String(times)} onChange={ev => put(f.kind === 'week' ? { weekTimes: ev.target.value } : { monthTimes: ev.target.value })} />
                {times === 1 ? 'time' : 'times'} a {f.kind}. It leaves your day once that is done.
              </label>
            )}
            {f.kind === 'every' && <label className="times-field sub">Every<input className="text" inputMode="numeric" value={f.n} onChange={ev => put({ n: ev.target.value })} />days after you last did it. It stays until it is done.</label>}
          </fieldset>

          <details open={extras}>
            <summary>More: amount, time of day, goal, area and colour</summary>
            <div className="more">
              <fieldset>
                <Check on={f.measured} onChange={measured => put({ measured })}>Count an amount</Check>
                {f.measured && (
                  <>
                    {period && <div className="sub"><Choice label="What the amount is for" value={f.per} onPick={per => put({ per })} options={[['time', 'Each time'], ['total', `In total this ${f.kind}`]]} /></div>}
                    <div className="level-fields sub">
                      {f.leveled && <label className="field">Commit<input className="text" inputMode="decimal" required placeholder="20" value={f.min} onChange={ev => put({ min: ev.target.value })} /></label>}
                      <label className="field">Target<input className="text" inputMode="decimal" required placeholder="30" value={f.target} onChange={ev => put({ target: ev.target.value })} /></label>
                      {f.leveled && <label className="field">Bonus<input className="text" inputMode="decimal" required placeholder="40" value={f.bonus} onChange={ev => put({ bonus: ev.target.value })} /></label>}
                      {!feeding && <label className="field">Unit<LineField value={f.unit} onChange={ev => put({ unit: ev.target.value })} placeholder="pages" maxLength={20} /></label>}
                    </div>
                    {feeding && <div className="lock sub"><p className="lock-line">🔒 <span>Unit taken from <b>{goal.name}</b>: <b>{goal.unit || 'no unit'}</b></span></p><button type="button" className="quiet" onClick={() => put({ feeding: false, unit: goal.unit })}>Unlock, and stop counting towards it</button></div>}
                    {was && was.n > 0 && <p className="hint sub">The {was.n} {was.unit} counted so far stay in its history. The total starts again in {unit || 'the new unit'}.</p>}
                    <div className="sub"><Check on={f.leveled} onChange={leveled => put({ leveled })}>Add a commit level and a bonus</Check></div>
                  </>
                )}
              </fieldset>
              <fieldset><legend>Time of day</legend><Choice label="Time of day" value={f.moment} onPick={moment => put({ moment })} options={MOMENTS.map(([id, icon, name]) => [id, `${icon} ${name}`.trim()] as const)} /></fieldset>
              <fieldset>
                <legend>What it is for</legend>
                {linkOptions(data, linkId(f) ?? '').length ? <Pick label="Vision or goal" none="Not linked" value={linkId(f)} options={linkOptions(data, linkId(f) ?? '')} onPick={id => put({ ...readLink(id), feeding: false })} /> : <p className="hint">Add a vision or a goal first, then you can link it here.</p>}
                {goal && !goal.doneDay && (
                  <div className="sub"><Check on={feeding} onChange={on => put({ feeding: on })}>{f.measured ? `Count every ${goal.unit || 'amount'} towards this goal` : `Each time adds 1 ${goal.unit}`.trim() + ' to this goal'}</Check></div>
                )}
              </fieldset>
              <fieldset><legend>Area and colour</legend><LookFields look={f} onChange={put} /></fieldset>
            </div>
          </details>
          {habit ? <ItemNotes link={{ table: 'habits', id: habit.id }} name={f.name.trim() || 'this habit'} /> : <NoteField name={f.name.trim() || 'this habit'} value={f.note} onChange={text => put({ note: text })} />}
          {habit && habit.createdDay < today && <p className="hint">Changes to how often, how much or how important count from today. Your past stays as it was.</p>}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {habit && <button type="button" className="danger" onClick={remove}>Delete habit</button>}
            <button type="button" className="quiet" onClick={close}>Cancel</button>
            <button className="primary" disabled={!!problem}>{habit ? 'Save changes' : 'Add habit'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
