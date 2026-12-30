import { useState, type FormEvent } from 'react'
import { addTask } from './db'
import { daySummary, momentum, standing, tasksToday, toDate } from './logic'
import { useApp } from './app-context'
import { DayBars } from './Bars'
import { HabitPad } from './HabitPad'
import { TaskRow } from './TaskRow'

export function Today() {
  const { data, today, go } = useApp()
  const { areas, habits, checkins, tasks } = data
  const [title, setTitle] = useState('')

  const rank = new Map(areas.map((a, i) => [a.id, i]))
  const place = (id: string | null) => (id ? rank.get(id)! : areas.length)
  // Only what could be done today: planned habits, and flexible ones that still need days.
  const shown = habits.filter(h => {
    const own = checkins.filter(c => c.habitId === h.id), s = standing(h, own, today)
    return own.some(c => c.day === today) || (h.schedule.kind === 'days' ? s.due : s.count < s.times)
  }).sort((a, b) => place(a.areaId) - place(b.areaId) || a.order - b.order)
  const list = tasksToday(tasks, today)
  const { done, total } = daySummary(data, today).all, open = total - done
  const score = Math.round(momentum(habits, checkins, today).at(-1)?.value ?? 0)
  const headline = total === 0 ? 'Nothing due today' : open === 0 ? 'That’s the whole day done.' : done === 0 ? `${total} to do today` : `${done} done, ${open} to go`

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    addTask({ title: title.trim(), day: today })
    setTitle('')
  }
  return (
    <>
      <section className="day">
        <p className="date">{toDate(today).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{headline}</h1>
        <DayBars />
        {habits.length > 0 && <p className="momentum-line"><strong>{score}</strong> momentum. {score === 0 ? 'Tick a habit to get it moving.' : 'A missed day only costs a tenth of it.'}</p>}
      </section>
      <div className="columns">
        <section>
          <div className="section-head"><h2>Habits</h2></div>
          {shown.length > 0 ? <ul className="pads">{shown.map(h => <li key={h.id}><HabitPad habit={h} day={today} /></li>)}</ul>
            : habits.length > 0 ? <p className="hint">No habits planned for today.</p>
            : <button className="first-pad" onClick={() => go('Habits')}>Set up your habits</button>}
        </section>
        <section>
          <div className="section-head"><h2>Tasks</h2></div>
          <form className="add-line" onSubmit={submit}>
            <input className="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Something to finish today" aria-label="New task for today" maxLength={200} enterKeyHint="done" />
          </form>
          <ul className="tasks">{list.map(t => <li key={t.id}><TaskRow task={t} hide={{ day: true }} /></li>)}</ul>
        </section>
      </div>
    </>
  )
}
