import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragOverEvent, type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { arrangeHabits } from './db'
import { standing, streak, type Area, type Checkin, type Habit, type Level } from './logic'

export const LEVEL_NAMES = { 1: 'Minimum', 2: 'Target', 3: 'Bonus' } as const
const LEVELS: Level[] = [1, 2, 3]
const NONE = 'none'
const zone = (areaId: string) => `zone:${areaId}`

interface PadProps { habit: Habit; own: Checkin[]; today: string; onLevel: (h: Habit, level: Level | 0, from: Element) => void; onEdit: (h: Habit) => void }

function Pad({ habit: h, own, today, onLevel, onEdit }: PadProps) {
  const level = own.find(c => c.day === today)?.level ?? 0
  const { due, count, times } = standing(h, own, today)
  const run = streak(h, own, today)
  const period = h.schedule.kind
  const met = period !== 'days' && count >= times
  const quiet = !level && (period === 'days' ? !due : met)
  const facts = [
    level && h.levels ? `${LEVEL_NAMES[level]}: ${h.levels.amounts[level - 1]} ${h.levels.unit}` : '',
    period !== 'days' ? `${count} of ${times} this ${period}` : quiet ? 'Not planned today' : '',
  ].filter(Boolean)

  return (
    <div className="pad" data-color={h.color % 6} data-level={level} data-quiet={quiet}>
      <button className="pad-main" aria-pressed={!!level} onClick={e => onLevel(h, level ? 0 : 2, e.currentTarget)}>
        <span className="pad-top">
          {h.icon && <span className="pad-icon" aria-hidden="true">{h.icon}</span>}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5" pathLength={1} /></svg>
        </span>
        <span className="pad-name">{h.name}</span>
        {facts.map(f => <span key={f} className="pad-fact">{f}</span>)}
        {run.current > 1 && <span className="pad-fact">🔥 {run.current} {run.unit}s in a row</span>}
      </button>
      {h.levels && (
        <div className="levels" role="group" aria-label={`How much, in ${h.levels.unit || 'your unit'}`}>
          {LEVELS.map(l => (
            <button key={l} aria-pressed={level === l} data-reached={level >= l} title={`${LEVEL_NAMES[l]}: ${h.levels!.amounts[l - 1]} ${h.levels!.unit}`}
              aria-label={`${h.name}, ${LEVEL_NAMES[l].toLowerCase()}, ${h.levels!.amounts[l - 1]} ${h.levels!.unit}`}
              onClick={e => onLevel(h, level === l ? 0 : l, e.currentTarget)}>{h.levels!.amounts[l - 1]}</button>
          ))}
        </div>
      )}
      <button className="pad-edit" aria-label={`Edit ${h.name}`} title="Edit" onClick={() => onEdit(h)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
    </div>
  )
}

function Slot({ id, children }: { id: string; children: ReactNode }) {
  // Pointer only: "Move earlier" and "Move later" in the edit window do the same from the keyboard.
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id })
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.25 : undefined }
  return <li ref={setNodeRef} style={style} {...listeners}>{children}</li>
}
function Zone({ area }: { area: { id: string; name: string; icon: string } }) {
  const { setNodeRef, isOver } = useDroppable({ id: zone(area.id) })
  return <div ref={setNodeRef} className="zone" data-over={isOver}>{area.icon} {area.name}</div>
}

type Groups = Record<string, string[]>
const detect: CollisionDetection = args => {
  const under = pointerWithin(args)
  return under.length ? under : closestCenter(args)
}

export function HabitBoard({ habits, areas, own, today, onLevel, onEdit }:
  { habits: Habit[]; areas: Area[]; own: (id: string) => Checkin[] } & Omit<PadProps, 'habit' | 'own'>) {
  const [draft, setDraft] = useState<Groups | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )
  // Once the saved order arrives, it takes over from the one shown during the drag.
  useEffect(() => { setDraft(null) }, [habits])

  const places = [...areas, { id: NONE, name: 'No area', icon: '' }]
  const saved: Groups = Object.fromEntries(places.map(p => [p.id, habits.filter(h => (h.areaId ?? NONE) === p.id).map(h => h.id)]))
  const groups = draft ?? saved
  const byId = new Map(habits.map(h => [h.id, h]))
  const placeOf = (g: Groups, id: string) => Object.keys(g).find(k => g[k].includes(id))
  const pad = (id: string) => {
    const h = byId.get(id)
    return h && <Pad habit={h} own={own(id)} today={today} onLevel={onLevel} onEdit={onEdit} />
  }

  const over = ({ active: a, over: o }: DragOverEvent) => {
    if (!o) return
    const id = String(a.id), from = placeOf(groups, id), to = placeOf(groups, String(o.id))
    if (!from || !to || from === to) return
    const target = [...groups[to]]
    target.splice(target.indexOf(String(o.id)), 0, id)
    setDraft({ ...groups, [from]: groups[from].filter(x => x !== id), [to]: target })
  }
  const end = ({ active: a, over: o }: DragEndEvent) => {
    setActive(null)
    const id = String(a.id), from = placeOf(groups, id)
    if (!o || !from) return setDraft(null)
    const next = { ...groups }, target = String(o.id)
    if (target.startsWith('zone:')) {
      const to = target.slice(5)
      next[from] = groups[from].filter(x => x !== id)
      next[to] = [...groups[to].filter(x => x !== id), id]
    } else if (groups[from].includes(target)) {
      next[from] = arrayMove(groups[from], groups[from].indexOf(id), groups[from].indexOf(target))
    }
    if (JSON.stringify(next) === JSON.stringify(saved)) return setDraft(null)
    setDraft(next)
    void arrangeHabits(places.flatMap(p => next[p.id].map(x => ({ id: x, areaId: p.id === NONE ? null : p.id }))))
  }

  const shown = places.filter(p => groups[p.id].length), empty = places.filter(p => !groups[p.id].length)
  return (
    <DndContext sensors={sensors} collisionDetection={detect} onDragStart={e => { setActive(String(e.active.id)); setDraft(saved) }}
      onDragOver={over} onDragEnd={end} onDragCancel={() => { setActive(null); setDraft(null) }}>
      <div className="board">{shown.map(p => (
        // Sized by the saved order, so that the layout holds still during a drag.
        <section key={p.id} className="area" data-wide={saved[p.id].length > 1} aria-label={p.name}>
          {(shown.length > 1 || p.id !== NONE) && <h3>{p.icon && <span aria-hidden="true">{p.icon} </span>}{p.name}</h3>}
          <SortableContext items={groups[p.id]} strategy={rectSortingStrategy}>
            <ul className="pads">{groups[p.id].map(id => <Slot key={id} id={id}>{pad(id)}</Slot>)}</ul>
          </SortableContext>
        </section>
      ))}</div>
      {active && empty.length > 0 && <div className="zones">{empty.map(p => <Zone key={p.id} area={p} />)}</div>}
      <DragOverlay dropAnimation={null}>{active && <div className="lifted">{pad(active)}</div>}</DragOverlay>
    </DndContext>
  )
}
