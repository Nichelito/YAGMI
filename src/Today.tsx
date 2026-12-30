import { useState, type FormEvent } from 'react'
import { addTask, editTask, setCheckin } from './db'
import { celebrate, cheer, playDone, playUndo } from './feedback'
import { momentum, standing, toDate, type Data, type Habit, type Level, type Task } from './logic'
import { HabitBoard } from './HabitBoard'
import { HabitDialog } from './HabitDialog'
import type { Notice } from './App'

export function Today({ data, today, notify }: { data: Data; today: string; notify: (n: Notice) => void }) {
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [title, setTitle] = useState('')
  const [areaId, setAreaId] = useState('')
  const { areas, habits, checkins, tasks } = data

  const own = (id: string) => checkins.filter(c => c.habitId === id)
  const levelOf = (h: Habit) => checkins.find(c => c.habitId === h.id && c.day === today)?.level ?? 0
  const due = (h: Habit) => standing(h, own(h.id), today).due
  const now = tasks.filter(t => (t.doneDay ? t.doneDay === today : t.day !== null && t.day <= today))
  const later = tasks.filter(t => !t.doneDay && (t.day === null || t.day > today))

  const doneHabits = habits.filter(levelOf), doneTasks = now.filter(t => t.doneDay)
  const done = doneHabits.length + doneTasks.length
  const open = habits.filter(h => !levelOf(h) && due(h)).length + now.length - doneTasks.length
  const total = done + open
  const score = Math.round(momentum(habits, checkins, today).at(-1)?.value ?? 0)
  const area = new Map(areas.map(a => [a.id, a]))

  const finish = (from: Element, level: Level, wasOpen: boolean, icon = '') => {
    const delay = playDone(done, level)
    cheer(from, level, delay, icon)
    if (wasOpen && open === 1 && total > 1) celebrate(delay)
  }
  const setLevel = (h: Habit, level: Level | 0, from: Element) => {
    const before = levelOf(h)
    if (!level) playUndo()
    else if (!before) finish(from, level, due(h), h.icon)
    else cheer(from, level, playDone(done - 1, level), h.icon) // same habit, different level
    void setCheckin(h, today, level)
  }
  const toggleTask = (t: Task, from: Element) => {
    if (t.doneDay) playUndo()
    else finish(from, 2, true)
    void editTask(t.id, t.doneDay ? { doneDay: null, day: today } : { doneDay: today })
  }
  const removeTask = (t: Task) => {
    void editTask(t.id, { deleted: true })
    notify({ text: `Deleted “${t.title}”`, undo: () => void editTask(t.id, { deleted: false }) })
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    void addTask(title.trim(), today, area.has(areaId) ? areaId : null)
    setTitle('')
  }
  const areaPicker = (value: string | null, label: string, change: (id: string | null) => void) => areas.length > 0 && (
    <span className="area-pick" title={label}>
      <span aria-hidden="true">{(value && area.get(value)?.icon) || '○'}</span>
      <select aria-label={label} value={value ?? ''} onChange={e => change(e.target.value || null)}>
        <option value="">No area</option>
        {areas.map(a => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
      </select>
    </span>
  )
  const taskArea = (t: Task) => areaPicker(t.areaId, `Area of ${t.title}`, id => void editTask(t.id, { areaId: id }))

  const segments = [
    ...doneHabits.map(h => ({ id: h.id, color: h.color % 6, icon: h.icon, level: levelOf(h) })),
    ...doneTasks.map(t => ({ id: t.id, color: 'task', icon: (t.areaId && area.get(t.areaId)?.icon) || '', level: 2 })),
  ]
  const headline = total === 0 ? (habits.length || tasks.length ? 'Nothing due today' : 'What do you want to keep doing?')
    : open === 0 ? 'That’s the whole day done.' : done === 0 ? `${total} to do today` : `${done} done, ${open} to go`
  const edited = habits.find(h => h.id === editing) ?? null

  return (
    <>
      <section className="day">
        <p className="date">{toDate(today).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{headline}</h1>
        {total > 0 && (
          <div className="run" role="img" aria-label={`${done} of ${total} done`}>
            {Array.from({ length: total }, (_, i) => {
              const s = segments[i]
              return <span key={s?.id ?? `empty-${i}`} className={s ? 'lit' : ''} data-color={s?.color} data-level={s?.level}>{total <= 12 && s?.icon}</span>
            })}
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
            : <HabitBoard habits={habits} areas={areas} own={own} today={today} onLevel={setLevel} onEdit={h => setEditing(h.id)} />}
          {habits.length > 1 && <p className="hint board-hint">Drag a habit to move it, also to another area.</p>}
        </section>

        <section>
          <div className="section-head"><h2>Tasks</h2></div>
          <form className="add-task" onSubmit={submit}>
            {areaPicker(areaId || null, 'Area of the new task', id => setAreaId(id ?? ''))}
            <input className="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Something to finish today" aria-label="New task" maxLength={200} />
            <button className="primary">Add task</button>
          </form>
          <ul className="tasks">
            {now.map(t => (
              <li key={t.id} className={t.doneDay ? 'done' : ''}>
                <label><input type="checkbox" checked={!!t.doneDay} onChange={e => toggleTask(t, e.currentTarget)} /><span>{t.title}</span></label>
                {taskArea(t)}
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
                    {taskArea(t)}
                    <button className="quiet" aria-label={`Move ${t.title} to today`} onClick={() => void editTask(t.id, { day: today })}>Do today</button>
                    <button className="quiet" aria-label={`Delete ${t.title}`} onClick={() => removeTask(t)}>Delete</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
      {editing && (editing === 'new' || edited) &&
        <HabitDialog habit={edited} habits={habits} areas={areas} today={today} notify={notify} close={() => setEditing(null)} />}
    </>
  )
}
