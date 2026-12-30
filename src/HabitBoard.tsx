import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragOverEvent, type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { arrangeHabits } from './db'
import type { Habit } from './logic'
import { useApp } from './app-context'
import { HabitPad } from './HabitPad'

const NONE = 'none'
const zone = (areaId: string) => `zone:${areaId}`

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

/** All habits by area, for the chosen day. Drag to reorder or to change area. */
export function HabitBoard({ day, onEdit }: { day: string; onEdit: (h: Habit) => void }) {
  const { habits, areas } = useApp().data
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
    return h && <HabitPad habit={h} day={day} onEdit={() => onEdit(h)} showTotal />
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
