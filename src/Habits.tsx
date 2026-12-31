import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { closestCenter, DndContext, MeasuringStrategy, pointerWithin, type CollisionDetection, DragOverlay, type DragEndEvent, type DragMoveEvent, type DragOverEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { arrangeHabits, editHabit } from './db'
import { activity, addDays, addsUp, dayLetters, groupChange, grouped, habitRate, longDate, lookOf, range, ruleNow, ruleOn, shortDate, standing, streak, total, weekNumber, withRule, type Habit } from './logic'
import { spotOf, useApp, type Spot } from './app-context'
import { Calendar, MomentumChart } from './charts'
import { paint } from './colors'
import { howOften, LEVELS, readAmount } from './HabitLine'
import { ListBar, useListed } from './ListBar'
import { usePrefs } from './prefs'
import { useDrag, usePress } from './press'
import { Dots } from './TaskRow'
import { count, DayNav, number, Pop } from './ui'

const percent = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`)

/** One day of one habit. A press moves it to the next state, a right-click or long press opens the amount. */
function Cell({ habit: h, day }: { habit: Habit; day: string }) {
  const { own: ownOf, setHabit } = useApp()
  const [at, setAt] = useState<Spot | null>(null)
  const [text, setText] = useState('')
  const own = ownOf(h), r = ruleOn(h, day), m = r.measure, s = standing(h, own, day), sums = addsUp(r), cell = useRef<HTMLButtonElement>(null)
  const open = () => { if (!m) return; setText(s.amount ? String(s.amount) : ''); setAt(spotOf(cell.current!)) }
  const press = () => {
    if (sums) return open()
    // Commit, target, bonus, then empty again. Without levels it is simply on or off.
    const next = !m ? (s.level ? 0 : 1) : m.levels ? [m.levels.min, m.target, m.levels.bonus, 0][s.level] : s.level ? 0 : m.target
    setHabit(h, day, next, cell.current!)
  }
  const hold = usePress(press, open)
  const save = () => { const n = readAmount(text, s.amount); if (n !== null && n !== s.amount) setHabit(h, day, n, cell.current!); setAt(null) }
  const state = s.level ? (m ? LEVELS[s.level] : 'done') : s.amount ? 'started' : 'not done', fill = sums ? Math.min(1, s.amount / m!.target) : s.level ? 1 : s.portion
  return (
    <>
      <button ref={cell} className="cell" data-level={s.level} data-off={!s.shown && !s.amount && !s.level} style={{ '--fill': fill } as CSSProperties}
        aria-label={`${h.name}, ${shortDate(day)}: ${state}${s.amount ? `, ${number(s.amount)} ${m?.unit ?? ''}` : ''}`} title={s.amount ? `${number(s.amount)} ${m?.unit ?? ''}` : m ? 'Right-click to type an amount' : undefined}
        {...hold} onTouchStart={e => { e.stopPropagation(); hold.onTouchStart(e) }} onMouseDown={e => e.stopPropagation()} />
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

function Row({ habit: h, week, drag }: { habit: Habit; week: string[]; drag: boolean }) {
  const { data, today, own: ownOf, view, edit } = useApp(), press = usePress(() => view('habits', h.id), () => edit('habits', h.id))
  const own = ownOf(h), look = lookOf(data, h), run = streak(h, own, today), rate = habitRate(h, own, today), sum = total(h, own), { must } = ruleNow(h)
  return (
    <div className="habit-row" style={paint(look.color)}>
      <span className="grip" aria-hidden="true">{drag && '⠿'}</span>
      <button className="habit-name" {...press} title={`${h.name}: see its graphs`}><span className="line-icon" aria-hidden="true">{look.icon || '•'}</span><span className="line-text"><span className="line-name">{h.name}</span><span className="line-facts">{must ? howOften(h) : `Nice-to · ${howOften(h)}`}</span></span></button>
      <div className="cells-row">{week.map(d => <Cell key={d} habit={h} day={d} />)}</div>
      <span className="stat" title={`Best: ${count(run.best, run.unit)}`}><strong>{run.current > 0 && '🔥 '}{count(run.current, run.unit)}</strong><small>best {run.best}</small></span>
      <span className="stat kept"><strong>{percent(rate)}</strong><small>kept, 30 days</small></span>
      <span className="stat sum"><strong>{number(sum.n)}</strong><small>{sum.unit}</small></span>
      <Dots name={h.name} onEdit={() => edit('habits', h.id)} />
    </div>
  )
}
function Slot({ id, off, children }: { id: string; off: boolean; children: ReactNode }) {
  const { setNodeRef, listeners, transform, transition, isDragging, isOver } = useSortable({ id, disabled: off })
  return <li ref={setNodeRef} {...listeners} data-lifted={isDragging} data-over={isOver} style={{ transform: CSS.Translate.toString(transform), transition }}>{children}</li>
}

// The line under the pointer, or else the nearest one.
const detect: CollisionDetection = args => { const under = pointerWithin(args); return under.length ? under : closestCenter(args) }
type Order = Record<string, string[]>
function Board({ week, habits }: { week: string[]; habits: Habit[] }) {
  const { data, today } = useApp(), { group, sort } = usePrefs().lists.habits.query, manual = sort[0]?.field === 'manual' && !sort[0].down
  const [draft, setDraft] = useState<Order | null>(null)
  const [active, setActive] = useState<string | null>(null), [height, setHeight] = useState(0)
  const sensors = useDrag()
  // Once the saved order arrives, it takes over from the one shown during the drag.
  useEffect(() => setDraft(null), [data.habits, group])
  const groups = grouped('habits', habits, group, data, today), saved: Order = Object.fromEntries(groups.map(g => [`g${g.id}`, g.items.map(h => h.id)]))
  // Which group something can go to depends on what the groups stand for.
  const changeFor = (h: Habit, to: string): Partial<Habit> | null => (group === 'must' ? { rules: withRule(h, { ...ruleNow(h), must: to === 'must' }, today) } : group ? groupChange('habits', h, group, to, data, today) : null)
  const canMove = !!group && !!data.habits[0] && !!changeFor(data.habits[0], ''), drag = manual || canMove
  const order = draft ?? saved, by = new Map(data.habits.map(h => [h.id, h])), home = (id: string) => (id in order ? id : Object.keys(order).find(k => order[k].includes(id)))
  const row = (id: string) => { const h = by.get(id); return h && <Row habit={h} week={week} drag={drag} /> }
  // While the pointer stands still, nothing changes, whatever moves underneath it.
  const still = useRef<{ x: number; y: number } | null>(null)
  const over = ({ active: a, over: o, delta }: DragOverEvent | DragMoveEvent) => {
    const id = String(a.id), from = home(id), to = o && home(String(o.id))
    if (!from || !to || from === to || !canMove || (still.current && Math.hypot(delta.x - still.current.x, delta.y - still.current.y) < 10)) return
    still.current = delta
    const list = [...order[to]], i = list.indexOf(String(o!.id))
    list.splice(i < 0 ? list.length : i, 0, id)
    setDraft({ ...order, [from]: order[from].filter(x => x !== id), [to]: list })
  }
  const end = ({ active: a, over: o }: DragEndEvent) => {
    setActive(null)
    const id = String(a.id), at = home(id), h = by.get(id)
    if (!at || !h) return setDraft(null)
    const to = o && manual ? order[at].indexOf(String(o.id)) : -1, next = to < 0 ? order : { ...order, [at]: arrayMove(order[at], order[at].indexOf(id), to) }
    const moved = !saved[at].includes(id)
    if (!moved && next[at].join() === saved[at].join()) return setDraft(null)
    setDraft(next)
    const change = moved ? changeFor(h, at.slice(1)) : null
    if (!manual) return void (change && editHabit(id, change))
    // Habits that a filter hides keep their place among the others.
    const line = Object.values(next).flat(), shown = new Set(line)
    void arrangeHabits(data.habits.map(x => (shown.has(x.id) ? line.shift()! : x.id)), change ? { id, change } : undefined)
  }
  return (
    <DndContext sensors={sensors} collisionDetection={detect} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} onDragStart={e => { still.current = null; setActive(String(e.active.id)); setHeight((e.activatorEvent.target as Element | null)?.closest('li')?.offsetHeight ?? 0); setDraft(saved) }} onDragOver={over} onDragMove={over} onDragEnd={end} onDragCancel={() => { setActive(null); setDraft(null) }}>
      {groups.map(g => {
        const key = `g${g.id}`, ids = order[key] ?? [], home = saved[key] ?? []
        // During a drag, a group grows by one line when something comes in and shrinks by one when it leaves. Otherwise the
        // next group would slide under a pointer that stands still.
        const left = !!active && canMove && home.includes(active) && !ids.includes(active), empty = !!active && canMove && !home.length
        return (ids.length > 0 || left || empty) && (
          <section key={g.id} className="line-group">
            {g.name && <h3>{g.icon} {g.name}</h3>}
            <SortableContext id={`g${g.id}`} items={left || empty ? [...ids, key] : ids} strategy={verticalListSortingStrategy}>
              <ul className="lines">{ids.map(id => <Slot key={id} id={id} off={!drag}>{row(id)}</Slot>)}{(left || empty) && <Slot id={key} off={false}><p className="drop-here line-slot" style={{ height }}>{left ? 'Back here' : ids.length ? '' : 'Drop it here'}</p></Slot>}</ul>
            </SortableContext>
          </section>
        )
      })}
      <DragOverlay className="overlay">{active && <div className="lifted">{row(active)}</div>}</DragOverlay>
    </DndContext>
  )
}

export function Habits() {
  const { data, today, points, create } = useApp(), { habits } = data, list = useListed('habits', habits)
  const [day, setDay] = useState(today)
  const week = range(addDays(day, -6), day), numbers = [...new Set([weekNumber(week[0]), weekNumber(day)])]
  const step = (by: number) => { const d = addDays(day, 7 * by); setDay(d > today ? today : d) }
  const stop = (e: MouseEvent) => e.preventDefault()
  return (
    <div className="habits">
      <div className="page-head"><h1>Habits</h1><button className="primary" onClick={() => create('habits')}>Add habit</button></div>
      {habits.length === 0 ? <p>Add something you want to keep doing. You can tick it here or on the Today page.</p> : (
        <>
          <div className="overview">
            <section><h2>Momentum</h2><MomentumChart points={points.slice(-60)} /></section>
            <section><h2>Days</h2><Calendar today={today} values={activity({ ...data, tasks: [] })} scale={n => (n === 0 ? 0 : Math.min(4, Math.ceil((4 * n) / Math.max(4, habits.length))))} caption={(n, d) => `${n} habit${n === 1 ? '' : 's'} ${d}`} hint="A stronger colour means more habits kept." /></section>
          </div>
          <ListBar kind="habits"><DayNav value={day} max={today} unit="7 days" onPick={setDay} onStep={step} /></ListBar>
          <div className="habit-table" onContextMenu={stop}>
            <div className="habit-row head">
              <span /><span className="week-no">Week {numbers.join('–')}</span>
              <div className="cells-row">{week.map(d => <span key={d} data-today={d === today} title={longDate(d)}>{dayLetters(d)}<strong>{Number(d.slice(8))}</strong></span>)}</div>
              <span /><span /><span /><span />
            </div>
            <Board week={week} habits={list} />
          </div>
          {!list.length && <p className="hint">No habits match.</p>}
          <p className="hint below">Press a day to move it to the next state. Right-click it, or hold it on a phone, to type an amount. Today follows the sorting and grouping of this page, but not its filters.</p>
        </>
      )}
    </div>
  )
}
