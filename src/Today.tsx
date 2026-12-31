import { useState, type FormEvent, type ReactNode } from 'react'
import { DndContext, DragOverlay, pointerWithin, useDraggable, useDroppable, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { addTask } from './db'
import { addDays, daySummary, grouped, longDate, nameDay, ruleOn, sorted, standing, tasksOn, type Task } from './logic'
import { useApp } from './app-context'
import { DayBars, MomentumCard, Stretch } from './Bars'
import { FrogAsk, FrogButton } from './Frog'
import { HabitLine } from './HabitLine'
import { setPrefs, usePrefs } from './prefs'
import { useDrag } from './press'
import { TaskRow } from './TaskRow'
import { Choice, DayNav } from './ui'

/** A task that can be dragged to another day, and that the frog of its day can be dropped on. */
function Movable({ task, day, children }: { task: Task; day: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, disabled: !!task.doneDay }), target = useDroppable({ id: `on:${task.id}`, data: { day }, disabled: !!task.doneDay })
  return <li ref={el => { setNodeRef(el); target.setNodeRef(el) }} {...listeners} className="drag" data-dragging={isDragging} data-frog-over={target.isOver}>{children}</li>
}
// A frog lands on the tasks of its own day, or back at its place. A task lands on a day.
const detect: CollisionDetection = args => {
  const frog = String(args.active.id).startsWith('frog:') && String(args.active.id).slice(5)
  return pointerWithin({ ...args, droppableContainers: args.droppableContainers.filter(({ id, data }) => (frog ? id === `back:${frog}` || data.current?.day === frog : !/^(on|back):/.test(String(id)))) })
}
function TaskList({ day, title, add, tools }: { day: string; title: string; add: string; tools?: ReactNode }) {
  const { data, today } = useApp(), { sort } = usePrefs()
  const [text, setText] = useState('')
  const { setNodeRef, isOver } = useDroppable({ id: day }), list = tasksOn(data.tasks, day, today, sort)
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { addTask({ title: text.trim(), day }); setText('') } }
  return (
    <section ref={setNodeRef} className="task-list" data-over={isOver}>
      <div className="section-head"><h2>{title}</h2>{tools}</div>
      <FrogAsk day={day} />
      {day >= today && <form className="add-line" onSubmit={submit}><input className="text" value={text} onChange={e => setText(e.target.value)} placeholder={add} aria-label={`New task: ${title}`} maxLength={200} enterKeyHint="done" /></form>}
      {list.length > 0 ? <ul className="tasks">{list.map(t => <Movable key={t.id} task={t} day={day}><TaskRow task={t} hide={{ day: true }} mark={<FrogButton day={day} />} /></Movable>)}</ul>
        : <p className="hint">{day < today ? 'No tasks that day.' : isOver ? 'Drop it here.' : 'Nothing here yet.'}</p>}
    </section>
  )
}

export function Today() {
  const { data, today, go, own, changeTask, frog } = useApp(), { sort, lists: { habits: { query } } } = usePrefs()
  const [day, setDay] = useState(today)
  const [moving, setMoving] = useState<Task | 'frog' | null>(null), sensors = useDrag()

  // Only what could be done that day, and whatever was.
  const shown = data.habits.filter(h => standing(h, own(h), day).shown || own(h).has(day))
  const groups = grouped('habits', sorted('habits', shown, query.sort, data, today), query.group, data, today).filter(g => g.items.length)
  const { all: { done, total }, extras } = daySummary(data, day, today), open = total - done, next = addDays(day, 1)
  const more = extras ? ` ${extras} extra${extras === 1 ? '' : 's'} on top.` : ''
  const headline = day > today ? (total ? `${total} planned` : 'Nothing planned yet')
    : total === 0 ? (day === today ? 'Nothing due today' : 'Nothing was due') : open === 0 ? 'That’s the whole day done.' : day < today ? `${done} of ${total} done` : done === 0 ? `${total} to do today` : `${done} done, ${open} to go`
  const drop = ({ active, over }: DragEndEvent) => {
    const t = moving
    setMoving(null)
    if (t === 'frog') { const on = over && String(over.id); if (on) frog(String(active.id).slice(5), on.startsWith('on:') ? on.slice(3) : null) }
    else if (t && over && active.id === t.id && String(over.id) !== (t.day! < today ? today : t.day)) changeTask(t, { day: String(over.id), span: 'day' })
  }
  const title = (d: string) => (d === today ? 'Today’s Tasks' : d === addDays(today, 1) ? 'Tomorrow’s Tasks' : `Tasks, ${nameDay(d, today)}`)

  return (
    <>
      <section className="day">
        <div className="day-head"><p className="date">{longDate(day)}</p><DayNav value={day} onPick={setDay} onStep={by => setDay(addDays(day, by))} /></div>
        <h1>{headline}{more && <small>{more}</small>}</h1>
        <DayBars day={day} />
        <div className="day-below"><MomentumCard /><Stretch day={day} onPick={setDay} /></div>
      </section>
      <div className="columns">
        <section>
          <div className="section-head"><h2>Habits</h2></div>
          {groups.map(g => (
            <section key={g.id} className="line-group">
              {g.name && (groups.length > 1 || g.id !== 'any' && g.id !== '') && <h3>{g.icon} {g.name}</h3>}
              <ul className="lines">{g.items.map(h => <li key={h.id}><HabitLine habit={h} day={day} /></li>)}</ul>
            </section>
          ))}
          {!shown.length && (data.habits.length ? <p className="hint">No habits planned for this day.</p> : <button className="first" onClick={() => go('habits')}>Set up your habits</button>)}
          {shown.some(h => !ruleOn(h, day).must) && <p className="hint below">Nice-tos are extras. The day is complete without them.</p>}
        </section>
        <DndContext sensors={sensors} collisionDetection={detect} onDragStart={e => setMoving(String(e.active.id).startsWith('frog:') ? 'frog' : (data.tasks.find(t => t.id === e.active.id) ?? null))} onDragEnd={drop} onDragCancel={() => setMoving(null)}>
          <div className="task-lists">
            <TaskList day={day} title={title(day)} add={day === today ? 'Something to finish today' : 'Something for this day'}
              tools={<Choice label="Sort tasks" value={sort} onPick={v => setPrefs({ sort: v })} options={[['due', 'Due'], ['priority', 'Priority']]} />} />
            {next > today && <TaskList day={next} title={title(next)} add="Something for the day after" />}
          </div>
          <DragOverlay dropAnimation={null} className="overlay">{moving === 'frog' ? <span className="frog-lifted">🐸</span> : moving && <div className="chip lifted-chip">{moving.title || 'Untitled'}</div>}</DragOverlay>
        </DndContext>
      </div>
    </>
  )
}
