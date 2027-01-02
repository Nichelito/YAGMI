import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { DndContext, DragOverlay, useDraggable, type DragStartEvent } from '@dnd-kit/core'
import { addTask } from './db'
import { addDays, addMonths, clock, columns, dateSpan, dayLetters, goalState, GREY, isFrog, longDate, lookOf, monthName, monthOf, placed, quarterFrom, range, toDate, weekOf, type Task } from './logic'
import { useApp } from './app-context'
import { FrogAsk, FrogButton } from './Frog'
import { Hourglass } from './Pending'
import { useDrag } from './press'
import { getPrefs, setPrefs, usePrefs } from './prefs'
import { Frog, TaskCheck, TaskRow, useFrog, useOpenTask, useTaskFacts } from './TaskRow'
import { Choice, DayNav, LineField, useAddLine } from './ui'

const HOUR = 48
type Drop = { kind: 'inbox' } | { kind: 'day' | 'week'; day: string } | { kind: 'time'; day: string; start: number } | { kind: 'frog'; day: string; id: string }
const sameDrop = (a: Drop | null, b: Drop | null) => JSON.stringify(a) === JSON.stringify(b)

function Drag({ task, from, className, children }: { task: Task; from: string; className?: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${from}:${task.id}`, data: { task }, disabled: !!task.doneDay })
  return <div ref={setNodeRef} {...listeners} className={`drag ${className ?? ''}`} data-dragging={isDragging}>{children}</div>
}
/** The colour of what a task is for, on its edge. */
const useEdge = (t: Task) => { const look = lookOf(useApp().data, t); return look.color !== GREY ? ({ '--edge-color': look.color } as CSSProperties) : undefined }

/** A task inside the calendar. */
function Chip({ task: t, from, day, drop }: { task: Task; from: string; day?: string; drop?: Drop | null }) {
  const open = useOpenTask(t), frog = useFrog(t), { late, facts } = useTaskFacts(t, { day: true, project: true })
  return (
    <Drag task={t} from={from}>
      <div className="chip" data-done={!!t.doneDay} data-frog={frog} data-frog-over={drop?.kind === 'frog' && drop.id === t.id} style={useEdge(t)} {...(day && !t.doneDay && { 'data-task': t.id, 'data-task-day': day })}>
        <TaskCheck task={t} /><button {...open}><Hourglass task={t} />{t.title || 'Untitled'}{late ? <b className="overdue"> {late}</b> : facts.length > 0 && <span> {facts.join(', ')}</span>}</button>{frog && (day && !t.doneDay ? <FrogButton day={day} /> : <Frog />)}
      </div>
    </Drag>
  )
}

/** A task with a time: drag to move, pull the bottom edge to change its length. */
function Block({ task: t, col, cols, from, day, drop }: { task: Task; col: number; cols: number; from: number; day: string; drop: Drop | null }) {
  const { changeTask } = useApp(), frog = useFrog(t), open = useOpenTask(t), edge = useEdge(t)
  const [pull, setPull] = useState<number | null>(null)
  const grab = useRef({ y: 0, minutes: 0 })
  const minutes = pull ?? t.minutes, start = t.start!
  useEffect(() => setPull(null), [t.minutes])
  const move = (e: PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    setPull(Math.max(15, Math.min(1440 - start, Math.round((grab.current.minutes + ((e.clientY - grab.current.y) / HOUR) * 60) / 15) * 15)))
  }
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div className="block-slot" style={{ top: ((start - from) / 60) * HOUR, height: Math.max(20, (minutes / 60) * HOUR - 2), left: `${(col / cols) * 100}%`, width: `calc(${100 / cols}% - 3px)` }}>
      <Drag task={t} from="time" className="fill">
        <div className="block" data-done={!!t.doneDay} data-frog={frog} data-frog-over={drop?.kind === 'frog' && drop.id === t.id} data-small={minutes < 60} style={edge} {...(!t.doneDay && { 'data-task': t.id, 'data-task-day': day })}>
          <TaskCheck task={t} />
          <button {...open}><strong><Hourglass task={t} />{t.title || 'Untitled'}</strong><span>{clock(start)} – {clock(start + minutes)}</span></button>{frog && (t.doneDay ? <Frog /> : <FrogButton day={day} />)}
        </div>
      </Drag>
      {!t.doneDay && <div className="pull" aria-hidden="true" onMouseDown={stop} onTouchStart={stop} onClick={stop}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { y: e.clientY, minutes: t.minutes } }}
        onPointerMove={move} onPointerUp={() => { if (pull !== null && pull !== t.minutes) changeTask(t, { minutes: pull }); else setPull(null) }} onPointerCancel={() => setPull(null)} />}
    </div>
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  return now
}
const useDue = () => {
  const { data, today } = useApp()
  return (inside: (d: string) => boolean) => [
    ...data.goals.filter(g => inside(g.due) && !g.doneDay && goalState(data, g, today).status !== 'reached').map(g => ({ id: g.id, text: `Goal: ${g.name}` })),
    ...data.tasks.filter(t => t.isProject && !t.doneDay && t.day && inside(t.day)).map(t => ({ id: t.id, text: `Due: ${t.title}` })),
  ]
}

function Times({ days, drop, moving }: { days: string[]; drop: Drop | null; moving: Task | null }) {
  const { data, today, create: add } = useApp(), prefs = usePrefs(), due = useDue()
  const now = useNow(), scroll = useRef<HTMLDivElement>(null)
  const all = data.tasks.filter(t => !t.isProject && t.day && t.span === 'day').map(t => ({ t, p: placed(t, today) })).filter(x => days.includes(x.p.day!)), timed = all.filter(x => x.p.start !== null)
  // The hours chosen in the settings, stretched if something is planned outside of them.
  const from = Math.floor(Math.min(prefs.from, ...timed.map(x => x.p.start!)) / 30) * 30, to = Math.ceil(Math.max(prefs.to, ...timed.map(x => Math.min(1440, x.p.start! + x.t.minutes))) / 30) * 30
  useLayoutEffect(() => { scroll.current!.scrollTop = Math.max(0, ((7.5 * 60 - from) / 60) * HOUR) }, [])
  const at = (d: string) => all.filter(x => x.p.day === d), minute = now.getHours() * 60 + now.getMinutes()
  const create = (e: MouseEvent<HTMLDivElement>, day: string) => {
    if (e.target !== e.currentTarget) return
    const start = Math.floor((from + ((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR) * 60) / 30) * 30
    add('tasks', { day, start })
  }
  const grid = { gridTemplateColumns: `${prefs.hours === 24 ? 3 : 4.3}rem repeat(${days.length}, minmax(0, 1fr))` }, hours = Array.from({ length: 25 }, (_, h) => h).filter(h => h * 60 > from && h * 60 < to)
  return (
    <div className="times" data-days={days.length}>
      <div className="times-inner">
        <div className="times-head" style={grid}>
          <span />
          {days.map(d => (
            <div key={d} className="all-day" data-drop="day" data-day={d} data-over={drop?.kind === 'day' && drop.day === d} data-today={d === today}>
              <p className="day-name">{dayLetters(d)} <strong>{Number(d.slice(8))}</strong></p>
              <FrogAsk day={d} short={days.length > 1} />
              {due(x => x === d).map(x => <p key={x.id} className="deadline">{x.text}</p>)}
              {at(d).filter(x => x.p.start === null).sort((a, b) => Number(isFrog(data.tasks, b.t, today) && !b.t.doneDay) - Number(isFrog(data.tasks, a.t, today) && !a.t.doneDay) || Number(!!a.t.doneDay) - Number(!!b.t.doneDay) || Number(b.p.late) - Number(a.p.late) || b.t.priority - a.t.priority).map(x => <Chip key={x.t.id} task={x.t} from="day" day={d} drop={drop} />)}
            </div>
          ))}
        </div>
        <div className="times-scroll" ref={scroll}>
          <div className="times-grid" style={{ ...grid, height: ((to - from) / 60) * HOUR }}>
            <div className="hours" aria-hidden="true">{hours.map(h => <span key={h} style={{ top: ((h * 60 - from) / 60) * HOUR }}>{clock(h * 60)}</span>)}</div>
            {days.map(d => {
              const list = timed.filter(x => x.p.day === d).map(x => ({ ...x.t, start: x.p.start! })), cols = columns(list)
              return (
                <div key={d} className="time-col" data-drop="time" data-day={d} data-from={from} data-today={d === today} style={{ backgroundSize: `100% ${HOUR}px`, backgroundPositionY: `${-((from % 60) / 60) * HOUR}px` }} onClick={e => create(e, d)}>
                  {d === today && minute >= from && minute <= to && <div className="now" style={{ top: ((minute - from) / 60) * HOUR }} />}
                  {list.map(t => <Block key={t.id} task={t} from={from} day={d} drop={drop} {...cols.get(t.id)!} />)}
                  {drop?.kind === 'time' && drop.day === d && moving && <div className="ghost" style={{ top: ((drop.start - from) / 60) * HOUR, height: Math.max(20, (moving.minutes / 60) * HOUR - 2) }}>{clock(drop.start)}</div>}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function Month({ cursor, drop, openDay }: { cursor: string; drop: Drop | null; openDay: (day: string) => void }) {
  const { data, today } = useApp(), due = useDue(), month = monthOf(cursor), first = weekOf(month), last = addDays(addMonths(month, 1), -1), days = range(first, addDays(weekOf(last), 6))
  const by = new Map<string, Task[]>()
  for (const t of data.tasks) { const p = placed(t, today); if (!t.isProject && p.day && t.span === 'day') by.set(p.day, [...(by.get(p.day) ?? []), t]) }
  return (
    <div className="month-view">
      <div className="month-inner">
        {days.slice(0, 7).map(d => <span key={d} className="day-name">{dayLetters(d)}</span>)}
        {days.map(d => {
          const list = (by.get(d) ?? []).sort((a, b) => Number(isFrog(data.tasks, b, today) && !b.doneDay) - Number(isFrog(data.tasks, a, today) && !a.doneDay) || Number(!!a.doneDay) - Number(!!b.doneDay) || (a.start ?? -1) - (b.start ?? -1) || b.priority - a.priority), marks = due(x => x === d), room = Math.max(1, 4 - marks.length)
          return (
            <div key={d} className="month-day" data-drop="day" data-day={d} data-out={monthOf(d) !== month} data-today={d === today} data-over={drop?.kind === 'day' && drop.day === d}>
              <button className="day-number" aria-label={longDate(d)} onClick={() => openDay(d)}>{Number(d.slice(8))}</button>
              {marks.map(x => <p key={x.id} className="deadline">{x.text}</p>)}
              {list.slice(0, list.length > room ? room - 1 : room).map(t => <Chip key={t.id} task={t} from="month" />)}
              {list.length > room && <button className="more-tasks" onClick={() => openDay(d)}>{list.length - room + 1} more</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Quarter({ cursor, drop, openWeek }: { cursor: string; drop: Drop | null; openWeek: (start: string) => void }) {
  const { data, today } = useApp(), due = useDue(), thisWeek = weekOf(today)
  const week = (t: Task) => { const d = placed(t, today).day; return d && weekOf(d) }
  return (
    <div className="quarter">
      {quarterFrom(cursor).map(({ month, weeks }) => (
        <section key={month}>
          <h3>{monthName(month)}</h3>
          {weeks.filter(w => w >= thisWeek || weeks.at(-1)! < thisWeek).map(w => (
            <div key={w} className="week-card" data-drop="week" data-day={w} data-over={drop?.kind === 'week' && drop.day === w} data-now={w === thisWeek} data-past={w < thisWeek}>
              <button className="week-name" onClick={() => openWeek(w)}>{dateSpan(w, addDays(w, 6))}</button>
              {due(d => d >= w && d <= addDays(w, 6)).map(x => <p key={x.id} className="deadline">{x.text}</p>)}
              {data.tasks.filter(t => !t.isProject && !t.doneDay && week(t) === w).sort((a, b) => b.priority - a.priority).map(t => <Chip key={t.id} task={t} from="quarter" />)}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

export function Calendar() {
  const { data: { tasks }, today, changeTask, frog } = useApp(), { view, split } = usePrefs()
  const [cursor, setCursor] = useState(today)
  const { text: title, setText: setTitle, submit: capture } = useAddLine(name => addTask({ title: name }))
  const [moving, setMoving] = useState<Task | null>(null), [frogDay, setFrogDay] = useState<string | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const pointer = useRef({ x: 0, y: 0 }), grab = useRef(0), target = useRef<Drop | null>(null)
  const sensors = useDrag()
  // On a narrow screen a single day reads best, until another view is chosen there.
  useEffect(() => { if (innerWidth < 760 && getPrefs().view === 'week') setPrefs({ view: 'day' }) }, [])

  const start = weekOf(cursor), thisWeek = weekOf(today), days = view === 'day' ? [cursor] : range(start, addDays(start, 6)), months = quarterFrom(cursor).map(m => m.month)
  const step = (n: number) => setCursor(view === 'day' ? addDays(cursor, n) : view === 'week' ? addDays(cursor, 7 * n) : view === 'month' ? addMonths(cursor, n) : addDays(addMonths(cursor, 3 * n), 14))
  const name = view === 'day' ? longDate(cursor) : view === 'week' ? dateSpan(start, addDays(start, 6)) : view === 'month' ? monthName(cursor) : `${toDate(months[0]).toLocaleDateString('en', { month: 'long' })} – ${monthName(months[2])}`

  const open = tasks.filter(t => !t.isProject && !t.doneDay), byWeight = (a: Task, b: Task) => b.priority - a.priority || b.createdAt - a.createdAt
  const inbox = open.filter(t => !t.day && !t.projectId).sort(byWeight), loose = open.filter(t => t.span === 'week' && t.day && placed(t, today).day === start).sort(byWeight)
  const projects = tasks.filter(p => p.isProject && !p.doneDay).map(p => ({ p, steps: open.filter(t => t.projectId === p.id && !t.day) })).filter(x => x.steps.length)

  // What is under the pointer right now. Read from the page itself, so scrolling during a drag just works.
  const look = () => {
    const { x, y } = pointer.current
    if (frogDay) {
      const under = document.elementFromPoint(x, y), task = under?.closest<HTMLElement>('[data-task]'), place = under?.closest<HTMLElement>('[data-frog-place]')
      const next: Drop | null = task?.dataset.taskDay === frogDay ? { kind: 'frog', day: frogDay, id: task.dataset.task! } : place ? { kind: 'frog', day: frogDay, id: '' } : null
      target.current = next
      return setDrop(old => (sameDrop(old, next) ? old : next))
    }
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]'), day = el?.dataset.day ?? ''
    let next: Drop | null = null
    if (el?.dataset.drop === 'inbox') next = { kind: 'inbox' }
    else if (el?.dataset.drop === 'day' || el?.dataset.drop === 'week') next = { kind: el.dataset.drop, day }
    else if (el?.dataset.drop === 'time') {
      const minute = Number(el.dataset.from) + ((y - grab.current - el.getBoundingClientRect().top) / HOUR) * 60
      next = { kind: 'time', day, start: Math.max(0, Math.min(1425, Math.round(minute / 15) * 15)) }
    }
    // The past can't be planned.
    if (next && 'day' in next && next.day < (next.kind === 'week' ? thisWeek : today)) next = null
    target.current = next
    setDrop(old => (sameDrop(old, next) ? old : next))
  }
  useEffect(() => {
    if (!moving && !frogDay) return
    const follow = (e: globalThis.PointerEvent | TouchEvent) => { const p = 'touches' in e ? e.touches[0] : e; if (p) { pointer.current = { x: p.clientX, y: p.clientY }; look() } }
    const timer = setInterval(look, 120) // keeps up while the page scrolls under a still pointer
    addEventListener('pointermove', follow); addEventListener('touchmove', follow)
    return () => { clearInterval(timer); removeEventListener('pointermove', follow); removeEventListener('touchmove', follow) }
  }, [moving, frogDay])
  const begin = ({ active, activatorEvent: e }: DragStartEvent) => {
    const p = 'touches' in e ? (e as TouchEvent).touches[0] : (e as unknown as globalThis.MouseEvent)
    pointer.current = { x: p.clientX, y: p.clientY }
    const lifted = (active.data.current as { frog?: string }).frog
    if (lifted) return setFrogDay(lifted)
    // Keep hold of a calendar block where it was grabbed. Anything else starts at the pointer.
    const block = (e.target as Element).closest('.block-slot')
    grab.current = block ? p.clientY - block.getBoundingClientRect().top : 8
    setMoving((active.data.current as { task: Task }).task)
  }
  const stop = () => { setMoving(null); setFrogDay(null); setDrop(null); target.current = null }
  const end = () => {
    const d = target.current, t = moving
    stop()
    if (d?.kind === 'frog') return frog(d.day, d.id || null)
    if (!d || !t) return
    // In the month, moving to another day keeps the time.
    changeTask(t, d.kind === 'inbox' ? { day: null, span: 'day', start: null } : { day: d.day, span: d.kind === 'week' ? 'week' : 'day', start: d.kind === 'time' ? d.start : view === 'month' && t.span === 'day' ? t.start : null })
  }
  const rows = (list: Task[], from: string) => list.map(t => <Drag key={t.id} task={t} from={from}><TaskRow task={t} hide={{ day: true, project: true }} /></Drag>)
  const openDay = (d: string) => { setCursor(d); setPrefs({ view: 'day' }) }

  return (
    <DndContext sensors={sensors} onDragStart={begin} onDragEnd={end} onDragCancel={stop}>
      <div className="plan" data-split={split}>
        <div className="page-head">
          <h1>{name}</h1>
          <div className="plan-tools">
            <DayNav value={cursor} onPick={setCursor} onStep={step} unit={view} />
            <Choice label="View" value={view} onPick={v => setPrefs({ view: v })} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter']]} />
            <button className="tool split" aria-label={split === 'side' ? 'Show tasks below' : 'Show tasks at the side'} title={split === 'side' ? 'Tasks below' : 'Tasks at the side'} onClick={() => setPrefs({ split: split === 'side' ? 'below' : 'side' })}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d={split === 'side' ? 'M3.5 14h17' : 'M10 4.5v15'} /></svg>
            </button>
          </div>
        </div>
        <div className="plan-body">
          <aside>
            <section className="tray" data-drop="inbox" data-over={drop?.kind === 'inbox'}>
              <h2>Inbox</h2>
              <form className="add-line" onSubmit={capture}><LineField value={title} onChange={e => setTitle(e.target.value)} placeholder="Type anything, press Enter" aria-label="Add to inbox" maxLength={200} enterKeyHint="done" /></form>
              {rows(inbox, 'inbox')}
              {inbox.length === 0 && <p className="hint">Empty. Everything has a place.</p>}
            </section>
            {(view === 'day' || view === 'week') && (
              <section className="tray" data-drop="week" data-day={start} data-over={drop?.kind === 'week'}>
                <h2>{start === thisWeek ? 'This week' : 'Some time that week'}</h2>
                {rows(loose, 'loose')}
                {loose.length === 0 && <p className="hint">Drop tasks here to do them some time this week.</p>}
              </section>
            )}
            {projects.map(({ p, steps }) => <details key={p.id} className="tray"><summary>{p.title} <span>{steps.length}</span></summary>{rows(steps, 'project')}</details>)}
          </aside>
          {view === 'quarter' ? <Quarter cursor={cursor} drop={drop} openWeek={w => { setCursor(w); setPrefs({ view: 'week' }) }} /> : view === 'month' ? <Month cursor={cursor} drop={drop} openDay={openDay} /> : <Times key={view} days={days} drop={drop} moving={moving} />}
        </div>
        <p className="hint">{view === 'quarter' ? 'Drag a task to the week you want to do it in. Press a week to open it.' : view === 'month' ? 'Drag a task to a day. Press a day to open it.' : 'Drag a task to a day or an hour. Right-click it to edit it. Click an empty hour to add one there.'}</p>
      </div>
      <DragOverlay dropAnimation={null} className="overlay">{frogDay ? <span className="frog-lifted">🐸</span> : moving && <div className="chip lifted-chip">{moving.title || 'Untitled'}</div>}</DragOverlay>
    </DndContext>
  )
}
