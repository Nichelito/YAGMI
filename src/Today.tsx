import { useEffect, useState, type ReactNode } from 'react'
import { DndContext, DragOverlay, pointerWithin, useDraggable, useDroppable, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { addTask, freshEntry, saveEntry } from './db'
import { addDays, entryFor, grouped, isComplete, isHoliday, longDate, nameDay, ruleOn, SCORE, scoreEmojis, scoreOf, sorted, standing, tasksOn, type Entry, type Task } from './logic'
import { useApp } from './app-context'
import { DayBars, MomentumCard, Stretch } from './Bars'
import { FrogAsk, FrogButton } from './Frog'
import { newGreeting } from './greetings'
import { HabitLine } from './HabitLine'
import { setPrefs, usePrefs } from './prefs'
import { useDrag } from './press'
import { TaskRow } from './TaskRow'
import { Choice, DayNav, LineField, useAddLine } from './ui'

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
  const { text, setText, submit } = useAddLine(title => addTask({ title, day }))
  const { setNodeRef, isOver } = useDroppable({ id: day }), list = tasksOn(data.tasks, day, today, sort)
  return (
    <section ref={setNodeRef} className="task-list" data-over={isOver}>
      <div className="section-head"><h2>{title}</h2>{tools}</div>
      <FrogAsk day={day} />
      {day >= today && <form className="add-line" onSubmit={submit}><LineField value={text} onChange={e => setText(e.target.value)} placeholder={add} aria-label={`New task: ${title}`} maxLength={200} enterKeyHint="done" /></form>}
      {list.length > 0 ? <ul className="tasks">{list.map(t => <Movable key={t.id} task={t} day={day}><TaskRow task={t} hide={{ day: true }} mark={<FrogButton day={day} />} /></Movable>)}</ul>
        : <p className="hint">{day < today ? 'No tasks that day.' : isOver ? 'Drop it here.' : 'Nothing here yet.'}</p>}
    </section>
  )
}

const EVENING_STARTS = 17
function useEvening() {
  const now = () => new Date().getHours() >= EVENING_STARTS, [evening, setEvening] = useState(now)
  useEffect(() => { const look = () => setEvening(now()), t = setInterval(look, 30_000); document.addEventListener('visibilitychange', look); return () => { clearInterval(t); document.removeEventListener('visibilitychange', look) } }, [])
  return evening
}
/** How the day was, from 1 to 5. In the evening it asks, before that it only offers. */
function DayScore({ day }: { day: string }) {
  const { data, today, journal } = useApp(), { evening: asks } = usePrefs(), evening = useEvening(), entry = entryFor(data, SCORE, day), score = scoreOf(entry), faces = scoreEmojis(day)
  const write = (entry?: Entry) => journal({ what: 'write', template: SCORE, day, evening: day === today, entry })
  if (score !== null) return <p className="day-score"><button className="scored" aria-label={`Day score ${score} of 5. Open it`} title={`Day score: ${score} of 5`} onClick={() => journal({ what: 'read', entry: entry!.id })}>{faces[score - 1]}</button></p>
  if (day > today) return null
  if (!asks.includes(SCORE)) {
    const left = evening && day === today ? asks.filter(t => { const e = entryFor(data, t, day); return !e || !isComplete(e) }) : []
    return left.length > 0 && <p className="day-score row">{left.map(id => <button key={id} className="as-link" onClick={() => journal({ what: 'write', template: id, day, evening: true })}>{data.templates.find(t => t.id === id)!.icon} {data.templates.find(t => t.id === id)!.name}</button>)}</p>
  }
  if (day < today || !evening) return <p className="day-score"><button className="as-link" onClick={() => write()}>{day === today ? 'Fill in Today Score' : 'Score this day'}</button></p>
  const pick = async (n: number) => { const x = entry ?? freshEntry(data.templates.find(t => t.id === SCORE)!, day, data); const scored = { ...x, answers: { ...x.answers, score: n } }; await saveEntry(scored); write(scored) }
  return <div className="day-score faces" role="group" aria-label="How was your day, from 1 to 5?">{faces.map((f, i) => <button key={i} aria-label={`${i + 1} of 5`} title={`${i + 1} of 5`} onClick={() => void pick(i + 1)}>{f}</button>)}</div>
}
// The same sentence until the app starts again or a new day begins.
let greeted = { day: '', say: newGreeting() }
const greet = (day: string) => { if (greeted.day !== day) greeted = { day, say: newGreeting() }; return greeted.say }

export function Today() {
  const { data, today, go, own, changeTask, frog } = useApp(), { sort, lists: { habits: { query } } } = usePrefs()
  const [day, setDay] = useState(today)
  const [moving, setMoving] = useState<Task | 'frog' | null>(null), sensors = useDrag()

  // Only what could be done that day, and whatever was.
  const shown = data.habits.filter(h => standing(h, own(h), day).shown || own(h).has(day))
  const groups = grouped('habits', sorted('habits', shown, query.sort, data, today), query.group, data, today).filter(g => g.items.length)
  const next = addDays(day, 1), name = nameDay(day, today), headline = day === today ? greet(today)(data.profile?.name ?? '') : name[0].toUpperCase() + name.slice(1)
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
        <h1>{headline}</h1>
        <DayScore key={day} day={day} />
        <DayBars day={day} />
        {isHoliday(day) && <p className="on-holiday">🌴 {day === today ? 'Holiday mode is on. Your habits rest, and whatever you do anyway counts.' : day > today ? 'Still on holiday, unless you come back before.' : 'You were on holiday.'}</p>}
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
