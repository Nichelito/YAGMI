import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { closestCenter, DndContext, MeasuringStrategy, pointerWithin, type CollisionDetection, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragOverEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { arrangeHabits } from './db'
import { activity, addDays, addsUp, dayLetters, habitRate, longDate, lookOf, momentum, range, ruleNow, ruleOn, shortDate, standing, streak, total, weekNumber, type Habit, type Moment } from './logic'
import { spotOf, useApp, type Spot } from './app-context'
import { AmountChart, Calendar, MomentumChart } from './charts'
import { paint } from './colors'
import { groupHabits } from './groups'
import { HabitDialog } from './HabitDialog'
import { LEVELS, readAmount } from './HabitLine'
import { setPrefs, usePrefs } from './prefs'
import { Choice, count, DayNav, Modal, number, Pop } from './ui'

const percent = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`)

/** One day of one habit. A press moves it to the next state, a right-click or long press opens the amount. */
function Cell({ habit: h, day }: { habit: Habit; day: string }) {
  const { own: ownOf, setHabit } = useApp()
  const [at, setAt] = useState<Spot | null>(null)
  const [text, setText] = useState('')
  const own = ownOf(h), r = ruleOn(h, day), m = r.measure, s = standing(h, own, day), sums = addsUp(r), cell = useRef<HTMLButtonElement>(null), touched = useRef(0)
  const open = () => { if (!m) return; setText(s.amount ? String(s.amount) : ''); setAt(spotOf(cell.current!)) }
  const press = () => {
    if (sums) return open()
    // Commit, target, bonus, then empty again. Without levels it is simply on or off.
    const next = !m ? (s.level ? 0 : 1) : m.levels ? [m.levels.min, m.target, m.levels.bonus, 0][s.level] : s.level ? 0 : m.target
    setHabit(h, day, next, cell.current!)
  }
  const save = () => { const n = readAmount(text, s.amount); if (n !== null && n !== s.amount) setHabit(h, day, n, cell.current!); setAt(null) }
  const state = s.level ? (m ? LEVELS[s.level] : 'done') : s.amount ? 'started' : 'not done', fill = sums ? Math.min(1, s.amount / m!.target) : s.level ? 1 : s.portion
  return (
    <>
      <button ref={cell} className="cell" data-level={s.level} data-off={!s.shown && !s.amount && !s.level} style={{ '--fill': fill } as CSSProperties}
        aria-label={`${h.name}, ${shortDate(day)}: ${state}${s.amount ? `, ${number(s.amount)} ${m?.unit ?? ''}` : ''}`} title={s.amount ? `${number(s.amount)} ${m?.unit ?? ''}` : m ? 'Right-click to type an amount' : undefined}
        onClick={press} onContextMenu={e => { e.preventDefault(); if (!touched.current && !at) open() }}
        onTouchStart={e => { e.stopPropagation(); touched.current = Date.now() }} onTouchMove={() => { touched.current = Infinity }}
        onTouchEnd={e => {
          // Opened when the finger lifts: lifting it would close a panel that is already open.
          if (m && Date.now() - touched.current > 420) { e.preventDefault(); open() }
          setTimeout(() => { touched.current = 0 }, 50)
        }} onMouseDown={e => e.stopPropagation()} />
      {at && (
        <Pop at={at} onClose={() => setAt(null)} className="amount-pop" label={`${h.name}, ${shortDate(day)}`}>
          <form onSubmit={e => { e.preventDefault(); save() }}>
            <p className="hint">{h.name}, {shortDate(day)}</p>
            <div className="row"><input className="text" data-autofocus inputMode="decimal" aria-label="Amount" placeholder="0" value={text} onChange={e => setText(e.target.value)} onFocus={e => e.target.select()} /><span>{m!.unit}</span><button className="primary">Save</button></div>
          </form>
        </Pop>
      )}
    </>
  )
}

function Row({ habit: h, week, onOpen, onEdit }: { habit: Habit; week: string[]; onOpen: () => void; onEdit: () => void }) {
  const { data, today, own: ownOf } = useApp()
  const own = ownOf(h), look = lookOf(data, h), run = streak(h, own, today), rate = habitRate(h, own, today), sum = total(h, own), { must, every: e } = ruleNow(h)
  const how = e.kind === 'day' ? (e.days.length === 7 ? 'Daily' : `${e.days.length} days a week`) : e.kind === 'every' ? `Every ${e.n} days` : addsUp(ruleNow(h)) ? `${number(ruleNow(h).measure!.target)} ${ruleNow(h).measure!.unit} a ${e.kind}` : e.times === 1 ? `Once a ${e.kind}` : `${e.times} times a ${e.kind}`
  return (
    <div className="habit-row" style={paint(look.color)}>
      <span className="grip" aria-hidden="true">⠿</span>
      <button className="habit-name" onClick={onOpen} title={`${h.name}: see its graphs`}><span className="line-icon" aria-hidden="true">{look.icon || '•'}</span><span className="line-text"><span className="line-name">{h.name}</span><span className="line-facts">{must ? how : `Nice-to · ${how}`}</span></span></button>
      <div className="cells-row">{week.map(d => <Cell key={d} habit={h} day={d} />)}</div>
      <span className="stat" title={`Best: ${count(run.best, run.unit)}`}><strong>{run.current > 0 && '🔥 '}{count(run.current, run.unit)}</strong><small>best {run.best}</small></span>
      <span className="stat kept"><strong>{percent(rate)}</strong><small>kept, 30 days</small></span>
      <span className="stat sum"><strong>{number(sum.n)}</strong><small>{sum.unit}</small></span>
      <button className="quiet edit" aria-label={`Edit ${h.name}`} title="Edit" onClick={onEdit}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></button>
    </div>
  )
}
function Slot({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, listeners, transform, transition, isDragging, isOver } = useSortable({ id })
  return <li ref={setNodeRef} {...listeners} data-lifted={isDragging} data-over={isOver} style={{ transform: CSS.Translate.toString(transform), transition }}>{children}</li>
}

// The line under the pointer, or else the nearest one.
const detect: CollisionDetection = args => { const under = pointerWithin(args); return under.length ? under : closestCenter(args) }
type Order = Record<string, string[]>
function Board({ week, onOpen, onEdit }: { week: string[]; onOpen: (h: Habit) => void; onEdit: (h: Habit) => void }) {
  const { data } = useApp(), { group } = usePrefs()
  const [draft, setDraft] = useState<Order | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }))
  // Once the saved order arrives, it takes over from the one shown during the drag.
  useEffect(() => setDraft(null), [data.habits, group])
  const groups = groupHabits(data, data.habits, group), saved: Order = Object.fromEntries(groups.map(g => [`g${g.id}`, g.habits.map(h => h.id)]))
  const order = draft ?? saved, by = new Map(data.habits.map(h => [h.id, h])), home = (id: string) => (id in order ? id : Object.keys(order).find(k => order[k].includes(id)))
  const row = (id: string) => { const h = by.get(id); return h && <Row habit={h} week={week} onOpen={() => onOpen(h)} onEdit={() => onEdit(h)} /> }
  const over = ({ active: a, over: o }: DragOverEvent) => {
    const id = String(a.id), from = home(id), to = o && home(String(o.id))
    if (!from || !to || from === to) return
    const list = [...order[to]], i = list.indexOf(String(o!.id))
    list.splice(i < 0 ? list.length : i, 0, id)
    setDraft({ ...order, [from]: order[from].filter(x => x !== id), [to]: list })
  }
  const end = ({ active: a, over: o }: DragEndEvent) => {
    setActive(null)
    const id = String(a.id), at = home(id), h = by.get(id)
    if (!at || !h) return setDraft(null)
    const to = o ? order[at].indexOf(String(o.id)) : -1, next = to < 0 ? order : { ...order, [at]: arrayMove(order[at], order[at].indexOf(id), to) }
    const moved = !saved[at].includes(id)
    if (!moved && next[at].join() === saved[at].join()) return setDraft(null)
    setDraft(next)
    const place = at.slice(1), look = lookOf(data, h)
    // Moving a linked habit to another area unlocks its look, since it no longer matches where it came from.
    const change = !moved ? undefined : group === 'moment' ? { moment: place as Moment } : look.source ? { override: true, icon: look.icon, color: look.color, areaId: place || null } : { areaId: place || null }
    void arrangeHabits(Object.values(next).flat(), change && { id, change })
  }
  return (
    <DndContext sensors={sensors} collisionDetection={detect} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} onDragStart={e => { setActive(String(e.active.id)); setDraft(saved) }} onDragOver={over} onDragEnd={end} onDragCancel={() => { setActive(null); setDraft(null) }}>
      {groups.map(g => {
        const ids = order[`g${g.id}`] ?? []
        return (ids.length > 0 || (active && group !== 'manual')) && (
          <section key={g.id} className="line-group">
            {g.name && <h3>{g.icon} {g.name}</h3>}
            <SortableContext id={`g${g.id}`} items={ids.length ? ids : [`g${g.id}`]} strategy={verticalListSortingStrategy}>
              <ul className="lines">{ids.length ? ids.map(id => <Slot key={id} id={id}>{row(id)}</Slot>) : <Slot id={`g${g.id}`}><p className="drop-here">Drop it here</p></Slot>}</ul>
            </SortableContext>
          </section>
        )
      })}
      <DragOverlay className="overlay">{active && <div className="lifted">{row(active)}</div>}</DragOverlay>
    </DndContext>
  )
}

function Detail({ habit: h, onClose, onEdit }: { habit: Habit; onClose: () => void; onEdit: () => void }) {
  const { data, today, own: ownOf } = useApp()
  const own = ownOf(h), run = streak(h, own, today), sum = total(h, own), m = ruleNow(h).measure, entries = [...own.values()], sums = addsUp(ruleNow(h))
  const facts = [[count(run.current, run.unit), 'Streak now'], [count(run.best, run.unit), 'Best streak'], [`${number(sum.n)} ${sum.unit}`, 'Since you started'], [percent(habitRate(h, own, today)), 'Kept, last 30 days']]
  return (
    <Modal name={h.name} onClose={onClose} className="detail">
      {close => (
        <>
          <div className="section-head"><h2>{lookOf(data, h).icon} {h.name}</h2><span><button className="quiet" onClick={onEdit}>Edit</button><button className="quiet" autoFocus onClick={close}>Close</button></span></div>
          <dl className="facts">{facts.map(([v, name]) => <div key={name}><dt>{name}</dt><dd>{v}</dd></div>)}</dl>
          {m && <><h3>Amount per day</h3><AmountChart target={sums ? null : m.target} unit={m.unit} days={range(addDays(today, -29), today).map(day => ({ day, amount: own.get(day)?.amount ?? 0 }))} /></>}
          <h3>Momentum of this habit alone</h3>
          <MomentumChart points={momentum([h], data.checkins, today).slice(-60)} />
          <h3>Days</h3>
          <Calendar today={today} values={new Map(entries.map(c => [c.day, standing(h, own, c.day).level + 1]))} scale={n => [0, 1, 2, 3, 4][n]}
            caption={(n, day) => `${['Nothing', sums ? 'Started' : 'Not quite enough', 'Commit', m ? 'Target' : 'Done', 'Bonus'][n]} ${day}`} hint={m?.levels ? 'A stronger colour is a higher level.' : 'Coloured days are done.'} />
        </>
      )}
    </Modal>
  )
}

export function Habits() {
  const { data, today, points } = useApp(), { habits } = data, { group } = usePrefs()
  const [day, setDay] = useState(today)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const week = range(addDays(day, -6), day), find = (id: string | null) => habits.find(h => h.id === id) ?? null, numbers = [...new Set([weekNumber(week[0]), weekNumber(day)])]
  const step = (by: number) => { const d = addDays(day, 7 * by); setDay(d > today ? today : d) }
  const stop = (e: MouseEvent) => e.preventDefault()
  return (
    <div className="habits">
      <div className="page-head"><h1>Habits</h1><button className="primary" onClick={() => setEditing('new')}>Add habit</button></div>
      {habits.length === 0 ? <p>Add something you want to keep doing. You can tick it here or on the Today page.</p> : (
        <>
          <div className="overview">
            <section><h2>Momentum</h2><MomentumChart points={points.slice(-60)} /></section>
            <section><h2>Days</h2><Calendar today={today} values={activity({ ...data, tasks: [] })} scale={n => (n === 0 ? 0 : Math.min(4, Math.ceil((4 * n) / Math.max(4, habits.length))))} caption={(n, d) => `${n} habit${n === 1 ? '' : 's'} ${d}`} hint="A stronger colour means more habits kept." /></section>
          </div>
          <div className="habit-tools">
            <Choice label="Group habits" value={group} onPick={g => setPrefs({ group: g })} options={[['moment', 'By time of day'], ['area', 'By area'], ['manual', 'My own order']]} />
            <DayNav value={day} max={today} unit="7 days" onPick={setDay} onStep={step} />
          </div>
          <div className="habit-table" onContextMenu={stop}>
            <div className="habit-row head">
              <span /><span className="week-no">Week {numbers.join('–')}</span>
              <div className="cells-row">{week.map(d => <span key={d} data-today={d === today} title={longDate(d)}>{dayLetters(d)}<strong>{Number(d.slice(8))}</strong></span>)}</div>
              <span /><span /><span /><span />
            </div>
            <Board week={week} onOpen={h => setOpen(h.id)} onEdit={h => setEditing(h.id)} />
          </div>
          <p className="hint below">Press a day to move it to the next state. Right-click it, or hold it on a phone, to type an amount. Drag a line to move it: Today follows the same order.</p>
        </>
      )}
      {open && find(open) && <Detail habit={find(open)!} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null) }} />}
      {editing && (editing === 'new' || find(editing)) && <HabitDialog habit={find(editing)} order={Math.max(-1, ...habits.map(h => h.order)) + 1} close={() => setEditing(null)} />}
    </div>
  )
}
