import { useEffect, useRef, useState } from 'react'
import { addDays, habitRate, momentum, nameDay, range, streak, toDate, total, type Habit } from './logic'
import { useApp } from './app-context'
import { AmountChart, Calendar, MomentumChart } from './charts'
import { HabitBoard } from './HabitBoard'
import { HabitDialog } from './HabitDialog'
import { count, DayPicker, number } from './ui'

const percent = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`)

function HabitDetail({ habit: h, onClose, onEdit }: { habit: Habit; onClose: () => void; onEdit: () => void }) {
  const { data, today } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  const own = data.checkins.filter(c => c.habitId === h.id), run = streak(h, own, today), sum = total(h, own)
  const by = new Map(own.map(c => [c.day, c]))
  const facts = [
    [count(run.current, run.unit), 'Streak now'], [count(run.best, run.unit), 'Best streak'],
    [`${number(sum.n)} ${sum.unit}`, 'Since you started'], [percent(habitRate(h, own, today)), 'Kept, last 30 days'],
  ]
  return (
    <dialog ref={ref} className="detail" onClose={onClose} aria-labelledby="detail-title">
      <div className="section-head">
        <h2 id="detail-title">{h.icon} {h.name}</h2>
        <span><button className="quiet" onClick={onEdit}>Edit</button><button className="quiet" autoFocus onClick={onClose}>Close</button></span>
      </div>
      <dl className="facts">{facts.map(([v, name]) => <div key={name}><dt>{name}</dt><dd>{v}</dd></div>)}</dl>
      {h.measure && <><h3>Amount per day</h3><AmountChart target={h.measure.target} unit={h.measure.unit} days={range(addDays(today, -29), today).map(day => ({ day, amount: by.get(day)?.amount ?? 0 }))} /></>}
      <h3>Momentum</h3>
      <MomentumChart points={momentum([h], own, today).slice(-60)} />
      <h3>Days</h3>
      <Calendar today={today} values={new Map(own.map(c => [c.day, c.level + 1]))} scale={n => [0, 1, 2, 3, 4][n]}
        caption={(n, day) => `${['Nothing', 'Not quite enough', 'Minimum', h.measure ? 'Target' : 'Done', 'Bonus'][n]} ${day}`} hint={h.measure?.levels ? 'A stronger colour is a higher level.' : 'Coloured days are done.'} />
    </dialog>
  )
}

export function Habits() {
  const { data: { habits, checkins }, today } = useApp()
  const [day, setDay] = useState(today)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => setDay(today), [today])
  // Seven days ending today, or around the chosen day when it is further back.
  const end = day > addDays(today, -7) ? today : addDays(day, 3)
  const strip = range(addDays(end, -6), end)
  const done = new Set(checkins.filter(c => c.level).map(c => c.id))
  const find = (id: string | null) => habits.find(h => h.id === id) ?? null

  return (
    <div className="habits">
      <div className="page-head"><h1>Habits</h1><button className="primary" onClick={() => setEditing('new')}>Add habit</button></div>
      {habits.length === 0 ? <p>Add something you want to keep doing. You can tick it here or on the Today page.</p> : (
        <>
          <div className="day-strip" role="group" aria-label="Day to fill in">
            {strip.map(d => (
              <button key={d} aria-pressed={d === day} onClick={() => setDay(d)}>
                {d === today ? 'Today' : toDate(d).toLocaleDateString('en', { weekday: 'short' })}<strong>{Number(d.slice(8))}</strong>
              </button>
            ))}
            <DayPicker value={null} none="Earlier" label="Fill in another day" max={today} onPick={setDay} />
          </div>
          {day !== today && <p className="hint">You are filling in {nameDay(day, today)}.</p>}
          <HabitBoard day={day} onEdit={h => setEditing(h.id)} />
          {habits.length > 1 && <p className="hint board-hint">Drag a habit to move it, also to another area.</p>}

          <section className="kpis">
            <h2>How they are going</h2>
            <div className="table-scroll">
              <table>
                <thead><tr><th scope="col">Habit</th><th scope="col">Last 7 days</th><th scope="col">Streak</th><th scope="col">Best</th><th scope="col">Kept, 30 days</th><th scope="col">So far</th></tr></thead>
                <tbody>
                  {habits.map(h => {
                    const own = checkins.filter(c => c.habitId === h.id), run = streak(h, own, today), rate = habitRate(h, own, today), sum = total(h, own)
                    return (
                      <tr key={h.id} data-color={h.color % 6}>
                        <th scope="row"><button className="row-open" onClick={() => setOpen(h.id)}>{h.icon} {h.name}</button></th>
                        <td><span className="dots">{range(addDays(today, -6), today).map(d => <i key={d} data-on={done.has(`${h.id}:${d}`)} />)}</span></td>
                        <td className="num">{run.current > 0 && '🔥 '}{count(run.current, run.unit)}</td>
                        <td className="num">{count(run.best, run.unit)}</td>
                        <td className="score"><div className="meter"><span style={{ width: `${(rate ?? 0) * 100}%` }} /></div><span className="num">{percent(rate)}</span></td>
                        <td className="num"><strong>{number(sum.n)}</strong> {sum.unit}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="hint">Press a habit to see its graphs.</p>
          </section>
        </>
      )}
      {open && find(open) && <HabitDetail habit={find(open)!} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null) }} />}
      {editing && (editing === 'new' || find(editing)) && <HabitDialog habit={find(editing)} close={() => setEditing(null)} />}
    </div>
  )
}
