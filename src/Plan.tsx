import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useSensor, useSensors, type DragStartEvent } from '@dnd-kit/core'
import { addTask, editTask } from './db'
import { addDays, clock, columns, dayKey, goalState, periodStart, placed, quarterFrom, range, toDate, type Task } from './logic'
import { useApp } from './app-context'
import { Check, TaskRow, useOpenTask, useTaskFacts } from './TaskRow'
import { Choice } from './ui'

const HOUR = 48, DAY = 24 * 60
type View = 'day' | 'week' | 'quarter'
type Drop = { kind: 'inbox' } | { kind: 'day' | 'week'; day: string } | { kind: 'time'; day: string; start: number }
const sameDrop = (a: Drop | null, b: Drop | null) => JSON.stringify(a) === JSON.stringify(b)

function Drag({ task, from, className, children }: { task: Task; from: string; className?: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${from}:${task.id}`, data: { task }, disabled: !!task.doneDay })
  return <div ref={setNodeRef} {...listeners} className={`drag ${className ?? ''}`} data-dragging={isDragging}>{children}</div>
}

/** A task inside the calendar. */
function Chip({ task: t, from }: { task: Task; from: string }) {
  const open = useOpenTask(t), facts = useTaskFacts(t, { day: true, project: true })
  return (
    <Drag task={t} from={from}>
      <div className="chip" data-done={!!t.doneDay} data-priority={t.priority}>
        <Check task={t} /><button {...open}>{t.title || 'Untitled'}{facts.length > 0 && <span> {facts.join(', ')}</span>}</button>
      </div>
    </Drag>
  )
}

/** A task with a time: drag to move, pull the bottom edge to change its length. */
function Block({ task: t, col, cols }: { task: Task; col: number; cols: number }) {
  const open = useOpenTask(t)
  const [pull, setPull] = useState<number | null>(null)
  const from = useRef({ y: 0, minutes: 0 })
  const minutes = pull ?? t.minutes, start = t.start!
  useEffect(() => setPull(null), [t.minutes])
  const move = (e: PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    setPull(Math.max(15, Math.min(DAY - start, Math.round((from.current.minutes + ((e.clientY - from.current.y) / HOUR) * 60) / 15) * 15)))
  }
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div className="block-slot" style={{ top: (start / 60) * HOUR, height: Math.max(20, (minutes / 60) * HOUR - 2), left: `${(col / cols) * 100}%`, width: `calc(${100 / cols}% - 3px)` }}>
      <Drag task={t} from="time" className="fill">
        <div className="block" data-done={!!t.doneDay} data-priority={t.priority} data-small={minutes < 60}>
          <Check task={t} />
          <button {...open}><strong>{t.title || 'Untitled'}</strong><span>{clock(start)}–{clock(start + minutes)}</span></button>
        </div>
      </Drag>
      {!t.doneDay && <div className="pull" aria-hidden="true" onMouseDown={stop} onTouchStart={stop} onClick={stop}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, minutes: t.minutes } }}
        onPointerMove={move} onPointerUp={() => { if (pull !== null && pull !== t.minutes) void editTask(t.id, { minutes: pull }); else setPull(null) }} onPointerCancel={() => setPull(null)} />}
    </div>
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  return now
}

function Times({ days, drop, moving }: { days: string[]; drop: Drop | null; moving: Task | null }) {
  const { data, today, openTask } = useApp()
  const now = useNow(), scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { scroll.current!.scrollTop = 7.5 * HOUR }, [])
  const placedTasks = data.tasks.filter(t => !t.isProject && t.day && t.span === 'day').map(t => ({ t, p: placed(t, today) }))
  const at = (d: string) => placedTasks.filter(x => x.p.day === d)
  const create = (e: MouseEvent<HTMLDivElement>, day: string) => {
    if (e.target !== e.currentTarget) return
    const start = Math.floor(((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR) * 2) * 30
    openTask(addTask({ title: '', day, start }), { left: e.clientX, top: e.clientY, bottom: e.clientY })
  }
  const grid = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` }
  return (
    <div className="times" data-days={days.length}>
      <div className="times-inner">
        <div className="times-head" style={grid}>
          <span />
          {days.map(d => {
            const due = data.tasks.filter(t => t.isProject && !t.doneDay && t.day === d)
            return (
              <div key={d} className="all-day" data-drop="day" data-day={d} data-over={drop?.kind === 'day' && drop.day === d} data-today={d === today}>
                <p className="day-name">{toDate(d).toLocaleDateString('en', { weekday: 'short' })} <strong>{Number(d.slice(8))}</strong></p>
                {due.map(t => <p key={t.id} className="deadline">Due: {t.title}</p>)}
                {at(d).filter(x => x.p.start === null).sort((a, b) => Number(!!a.t.doneDay) - Number(!!b.t.doneDay) || b.t.priority - a.t.priority).map(x => <Chip key={x.t.id} task={x.t} from="day" />)}
              </div>
            )
          })}
        </div>
        <div className="times-scroll" ref={scroll}>
          <div className="times-grid" style={{ ...grid, height: 24 * HOUR }}>
            <div className="hours" aria-hidden="true">{range2(1, 23).map(h => <span key={h} style={{ top: h * HOUR }}>{clock(h * 60)}</span>)}</div>
            {days.map(d => {
              const timed = at(d).filter(x => x.p.start !== null).map(x => ({ ...x.t, start: x.p.start })), cols = columns(timed as (Task & { start: number })[])
              return (
                <div key={d} className="time-col" data-drop="time" data-day={d} data-today={d === today} style={{ backgroundSize: `100% ${HOUR}px` }} onClick={e => create(e, d)}>
                  {d === today && <div className="now" style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR }} />}
                  {timed.map(t => <Block key={t.id} task={t} {...cols.get(t.id)!} />)}
                  {drop?.kind === 'time' && drop.day === d && moving && <div className="ghost" style={{ top: (drop.start / 60) * HOUR, height: Math.max(20, (moving.minutes / 60) * HOUR - 2) }}>{clock(drop.start)}</div>}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
const range2 = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const brief = (d: string) => toDate(d).toLocaleDateString('en', { day: 'numeric', month: 'short' })

function Quarter({ cursor, drop, openWeek }: { cursor: string; drop: Drop | null; openWeek: (monday: string) => void }) {
  const { data, today } = useApp()
  const thisWeek = periodStart('week', today)
  const weekOf = (t: Task) => { const d = placed(t, today).day; return d && periodStart('week', d) }
  return (
    <div className="quarter">
      {quarterFrom(cursor).map(({ month, weeks }) => (
        <section key={month}>
          <h3>{toDate(month).toLocaleDateString('en', { month: 'long' })}</h3>
          {weeks.filter(w => w >= thisWeek || weeks.at(-1)! < thisWeek).map(w => {
            const end = addDays(w, 6), inside = (d: string | null) => !!d && d >= w && d <= end
            return (
              <div key={w} className="week-card" data-drop="week" data-day={w} data-over={drop?.kind === 'week' && drop.day === w} data-now={w === thisWeek} data-past={w < thisWeek}>
                <button className="week-name" onClick={() => openWeek(w)}>{brief(w)} – {brief(end)}</button>
                {data.goals.filter(g => inside(g.due) && goalState(g, data.goalLogs, today).status !== 'reached').map(g => <p key={g.id} className="deadline">Goal: {g.name}</p>)}
                {data.tasks.filter(t => t.isProject && !t.doneDay && inside(t.day)).map(t => <p key={t.id} className="deadline">Due: {t.title}</p>)}
                {data.tasks.filter(t => !t.isProject && !t.doneDay && weekOf(t) === w).sort((a, b) => b.priority - a.priority).map(t => <Chip key={t.id} task={t} from="quarter" />)}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}

const saved = (): View => { try { const v = localStorage.getItem('yagmi-plan'); if (v === 'day' || v === 'week' || v === 'quarter') return v } catch { /* private mode */ } return innerWidth < 760 ? 'day' : 'week' }

export function Plan() {
  const { data: { tasks }, today } = useApp()
  const [view, setView] = useState<View>(saved)
  const [cursor, setCursor] = useState(today)
  const [title, setTitle] = useState('')
  const [moving, setMoving] = useState<Task | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const pointer = useRef({ x: 0, y: 0 }), grab = useRef(0), target = useRef<Drop | null>(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }))

  const pickView = (v: View) => { setView(v); try { localStorage.setItem('yagmi-plan', v) } catch { /* private mode */ } }
  const monday = periodStart('week', cursor), thisWeek = periodStart('week', today)
  const days = view === 'day' ? [cursor] : range(monday, addDays(monday, 6))
  const shift = (n: number) => {
    const d = toDate(cursor)
    setCursor(view === 'quarter' ? dayKey(new Date(d.getFullYear(), d.getMonth() + 3 * n, 15)) : addDays(cursor, n * (view === 'day' ? 1 : 7)))
  }
  const months = quarterFrom(cursor).map(m => m.month)
  const name = view === 'day' ? toDate(cursor).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })
    : view === 'week' ? `${brief(monday)} – ${brief(addDays(monday, 6))}` : months.map(m => toDate(m).toLocaleDateString('en', { month: 'long' })).filter((_, i) => i !== 1).join(' – ')

  const open = tasks.filter(t => !t.isProject && !t.doneDay)
  const byWeight = (a: Task, b: Task) => b.priority - a.priority || b.createdAt - a.createdAt
  const inbox = open.filter(t => !t.day && !t.projectId).sort(byWeight)
  const loose = open.filter(t => t.span === 'week' && t.day && placed(t, today).day === monday).sort(byWeight)
  const projects = tasks.filter(p => p.isProject && !p.doneDay).map(p => ({ p, steps: open.filter(t => t.projectId === p.id && !t.day) })).filter(x => x.steps.length)

  // What is under the pointer right now. Read from the page itself, so scrolling during a drag just works.
  const look = () => {
    const { x, y } = pointer.current
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]'), day = el?.dataset.day ?? ''
    let next: Drop | null = null
    if (el?.dataset.drop === 'inbox') next = { kind: 'inbox' }
    else if (el?.dataset.drop === 'day' || el?.dataset.drop === 'week') next = { kind: el.dataset.drop, day }
    else if (el?.dataset.drop === 'time') {
      const top = y - grab.current - el.getBoundingClientRect().top
      next = { kind: 'time', day, start: Math.max(0, Math.min(DAY - 15, Math.round(((top / HOUR) * 60) / 15) * 15)) }
    }
    // The past can't be planned.
    if (next && 'day' in next && next.day < (next.kind === 'week' ? thisWeek : today)) next = null
    target.current = next
    setDrop(old => (sameDrop(old, next) ? old : next))
  }
  useEffect(() => {
    if (!moving) return
    const follow = (e: globalThis.PointerEvent | TouchEvent) => {
      const p = 'touches' in e ? e.touches[0] : e
      if (p) { pointer.current = { x: p.clientX, y: p.clientY }; look() }
    }
    const timer = setInterval(look, 120) // keeps up while the page scrolls under a still pointer
    addEventListener('pointermove', follow); addEventListener('touchmove', follow)
    return () => { clearInterval(timer); removeEventListener('pointermove', follow); removeEventListener('touchmove', follow) }
  }, [moving])
  const start = ({ active, activatorEvent: e }: DragStartEvent) => {
    const p = 'touches' in e ? (e as TouchEvent).touches[0] : (e as unknown as globalThis.MouseEvent)
    pointer.current = { x: p.clientX, y: p.clientY }
    // Keep hold of a calendar block where it was grabbed. Anything else starts at the pointer.
    const block = (e.target as Element).closest('.block-slot')
    grab.current = block ? p.clientY - block.getBoundingClientRect().top : 8
    setMoving((active.data.current as { task: Task }).task)
  }
  const stop = () => { setMoving(null); setDrop(null); target.current = null }
  const end = () => {
    const d = target.current, t = moving
    stop()
    if (!d || !t) return
    void editTask(t.id, d.kind === 'inbox' ? { day: null, span: 'day', start: null } : { day: d.day, span: d.kind === 'week' ? 'week' : 'day', start: d.kind === 'time' ? d.start : null })
  }
  const capture = (e: FormEvent) => { e.preventDefault(); if (title.trim()) { addTask({ title: title.trim() }); setTitle('') } }
  const rows = (list: Task[], from: string) => list.map(t => <Drag key={t.id} task={t} from={from}><TaskRow task={t} hide={{ day: true, project: true }} /></Drag>)

  return (
    <DndContext sensors={sensors} onDragStart={start} onDragEnd={end} onDragCancel={stop}>
      <div className="plan" data-moving={!!moving}>
        <div className="page-head">
          <h1>{name}</h1>
          <div className="plan-tools">
            <button className="quiet" aria-label="Earlier" onClick={() => shift(-1)}>‹</button>
            <button className="quiet" onClick={() => setCursor(today)}>Today</button>
            <button className="quiet" aria-label="Later" onClick={() => shift(1)}>›</button>
            <Choice label="View" value={view} onPick={pickView} options={[['day', 'Day'], ['week', 'Week'], ['quarter', 'Quarter']]} />
          </div>
        </div>
        <div className="plan-body">
          <aside>
            <section className="tray" data-drop="inbox" data-over={drop?.kind === 'inbox'}>
              <h2>Inbox</h2>
              <form className="add-line" onSubmit={capture}><input className="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Type anything, press Enter" aria-label="Add to inbox" maxLength={200} enterKeyHint="done" /></form>
              {rows(inbox, 'inbox')}
              {inbox.length === 0 && <p className="hint">Empty. Everything has a place.</p>}
            </section>
            {view !== 'quarter' && (
              <section className="tray" data-drop="week" data-day={monday} data-over={drop?.kind === 'week'}>
                <h2>{monday === thisWeek ? 'This week' : `Week of ${brief(monday)}`}</h2>
                {rows(loose, 'loose')}
                {loose.length === 0 && <p className="hint">Drop tasks here to do them some time this week.</p>}
              </section>
            )}
            {projects.map(({ p, steps }) => <details key={p.id} className="tray"><summary>{p.title} <span>{steps.length}</span></summary>{rows(steps, 'project')}</details>)}
          </aside>
          {view === 'quarter' ? <Quarter cursor={cursor} drop={drop} openWeek={w => { setCursor(w); pickView('week') }} /> : <Times key={view} days={days} drop={drop} moving={moving} />}
        </div>
        <p className="hint">{view === 'quarter' ? 'Drag a task to the week you want to do it in. Press a week to open it.' : 'Drag a task to a day or an hour. Click or right-click it for priority, project and goal. Click an empty hour to add one there.'}</p>
      </div>
      <DragOverlay dropAnimation={null} className="overlay">{moving && <div className="chip lifted-chip" data-priority={moving.priority}>{moving.title || 'Untitled'}</div>}</DragOverlay>
    </DndContext>
  )
}
