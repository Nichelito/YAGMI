import { useState, type FormEvent } from 'react'
import { addTask, editTask, setCheckin } from './db'
import { celebrate, playDone, playUndo } from './feedback'
import { checkinId, isPlanned, momentum, type Data, type Habit, type Task, toDate } from './logic'
import { HabitDialog } from './HabitDialog'
import type { Notice } from './App'

export function Today({ data, today, notify }: { data: Data; today: string; notify: (n: Notice) => void }) {
  const [editing, setEditing] = useState<Habit | 'new' | null>(null)
  const [title, setTitle] = useState('')
  const { habits, checkins, tasks } = data

  const ticked = new Set(checkins.map(c => c.id))
  const isDone = (h: Habit) => ticked.has(checkinId(h.id, today))
  const planned = habits.filter(h => isPlanned(h, today) || isDone(h))
  const resting = habits.filter(h => !planned.includes(h))
  const now = tasks.filter(t => (t.doneDay ? t.doneDay === today : t.day !== null && t.day <= today))
  const later = tasks.filter(t => !t.doneDay && (t.day === null || t.day > today))

  const doneHabits = planned.filter(isDone), doneTasks = now.filter(t => t.doneDay)
  const done = doneHabits.length + doneTasks.length
  const total = planned.length + now.length
  const score = Math.round(momentum(habits, checkins, today).at(-1)?.value ?? 0)

  const react = (finishing: boolean, wasPlanned = true) => {
    if (!finishing) return playUndo()
    playDone(done)
    if (wasPlanned && done + 1 === total && total > 1) celebrate()
  }
  const toggleHabit = (h: Habit) => { react(!isDone(h), planned.includes(h)); void setCheckin(h.id, today, !isDone(h)) }
  const toggleTask = (t: Task) => { react(!t.doneDay); void editTask(t.id, t.doneDay ? { doneDay: null, day: today } : { doneDay: today }) }
  const removeTask = (t: Task) => {
    void editTask(t.id, { deleted: true })
    notify({ text: `Deleted “${t.title}”`, undo: () => void editTask(t.id, { deleted: false }) })
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    void addTask(title.trim(), today)
    setTitle('')
  }

  const pad = (h: Habit) => (
    <li key={h.id} className="pad-slot">
      <button className="pad" data-color={h.color % 6} aria-pressed={isDone(h)} onClick={() => toggleHabit(h)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5" pathLength={1} /></svg>
        <span>{h.name}</span>
      </button>
      <button className="pad-edit" aria-label={`Edit ${h.name}`} title="Edit" onClick={() => setEditing(h)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
    </li>
  )
  const segments = [
    ...doneHabits.map(h => ({ id: h.id, color: h.color % 6 })),
    ...doneTasks.map(t => ({ id: t.id, color: 'task' })),
  ]

  return (
    <>
      <section className="day">
        <p className="date">{toDate(today).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{total === 0 ? 'What do you want to keep doing?' : done === total ? 'That’s the whole day done.' : done === 0 ? `${total} to do today` : `${done} done, ${total - done} to go`}</h1>
        {total > 0 && (
          <div className="run" role="img" aria-label={`${done} of ${total} done`}>
            {Array.from({ length: total }, (_, i) => (
              <span key={segments[i]?.id ?? `empty-${i}`} className={segments[i] ? 'lit' : ''} data-color={segments[i]?.color} />
            ))}
          </div>
        )}
        {habits.length > 0 && <p className="momentum-line"><strong>{score}</strong> momentum. {score === 0 ? 'Tick a habit to get it moving.' : 'A missed day only costs a tenth of it.'}</p>}
      </section>

      <div className="columns">
        <section>
          <div className="section-head">
            <h2>Habits</h2>
            <button className="quiet" onClick={() => setEditing('new')}>Add habit</button>
          </div>
          {habits.length === 0
            ? <button className="first-pad" onClick={() => setEditing('new')}>Add your first habit</button>
            : <ul className="pads">{planned.map(pad)}</ul>}
          {resting.length > 0 && <><h3>Not planned today</h3><ul className="pads resting">{resting.map(pad)}</ul></>}
        </section>

        <section>
          <div className="section-head"><h2>Tasks</h2></div>
          <form className="add-task" onSubmit={submit}>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Something to finish today" aria-label="New task" maxLength={200} />
            <button>Add task</button>
          </form>
          <ul className="tasks">
            {now.map(t => (
              <li key={t.id} className={t.doneDay ? 'done' : ''}>
                <label><input type="checkbox" checked={!!t.doneDay} onChange={() => toggleTask(t)} /><span>{t.title}</span></label>
                {!t.doneDay && <button className="quiet" aria-label={`Move ${t.title} to later`} onClick={() => void editTask(t.id, { day: null })}>Later</button>}
                <button className="quiet" aria-label={`Delete ${t.title}`} onClick={() => removeTask(t)}>Delete</button>
              </li>
            ))}
          </ul>
          {later.length > 0 && (
            <>
              <h3>Later</h3>
              <ul className="tasks">
                {later.map(t => (
                  <li key={t.id}>
                    <span className="later-title">{t.title}</span>
                    <button className="quiet" aria-label={`Move ${t.title} to today`} onClick={() => void editTask(t.id, { day: today })}>Do today</button>
                    <button className="quiet" aria-label={`Delete ${t.title}`} onClick={() => removeTask(t)}>Delete</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
      {editing && <HabitDialog habit={editing === 'new' ? null : editing} nextColor={habits.length % 6} today={today} notify={notify} close={() => setEditing(null)} />}
    </>
  )
}
