import type { MouseEvent } from 'react'
import { clock, lookOf, nameDay, placed, shortDate, type Task } from './logic'
import { spotOf, useApp } from './app-context'

export const PRIORITIES = ['No priority', 'Low', 'Medium', 'High'] as const
/** Opens the task panel where the pointer is, on click and right-click alike. */
export function useOpenTask(t: Task) {
  const { openTask } = useApp()
  const at = (e: MouseEvent) => (e.clientX || e.clientY ? { left: e.clientX, top: e.clientY, bottom: e.clientY } : spotOf(e.currentTarget))
  return { onClick: (e: MouseEvent) => openTask(t.id, at(e)), onContextMenu: (e: MouseEvent) => { e.preventDefault(); openTask(t.id, at(e)) } }
}
export function TaskCheck({ task: t }: { task: Task }) {
  const { toggleTask } = useApp()
  // Presses on the box should tick, not drag.
  return <input type="checkbox" className="check" data-priority={t.priority} checked={!!t.doneDay} aria-label={`Done: ${t.title || 'Untitled'}`}
    onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()} onChange={e => toggleTask(t, e.currentTarget)} />
}
export const PriorityMark = ({ priority: p }: { priority: Task['priority'] }) => (p ? <b className="priority" data-priority={p} title={`${PRIORITIES[p]} priority`} aria-label={`${PRIORITIES[p]} priority`}>{'!'.repeat(p)}</b> : null)

export interface Hide { day?: boolean; project?: boolean; priority?: boolean; look?: boolean }
/** What there is to know about a task, in a few words. */
export function useTaskFacts(t: Task, hide: Hide = {}): { late: string; facts: string[] } {
  const { data, today } = useApp(), p = placed(t, today), project = data.tasks.find(x => x.id === t.projectId)
  return {
    late: p.late ? `Overdue, ${shortDate(t.day!, t.day!.slice(0, 4) !== today.slice(0, 4))}` : '',
    facts: [
      p.start !== null ? clock(p.start) : '',
      !hide.day && !p.late && t.day && !t.doneDay ? (t.span === 'week' ? `week of ${shortDate(p.day!, false)}` : nameDay(t.day, today)) : '',
      !hide.day && t.doneDay ? `done ${nameDay(t.doneDay, today)}` : '',
      !hide.project && project ? project.title || 'Untitled' : '',
    ].filter(Boolean),
  }
}
export function TaskRow({ task: t, hide }: { task: Task; hide?: Hide }) {
  const { data } = useApp(), open = useOpenTask(t), { late, facts } = useTaskFacts(t, hide), look = lookOf(data, t), area = data.areas.find(a => a.id === look.areaId)
  return (
    <div className="task" data-done={!!t.doneDay}>
      <TaskCheck task={t} />
      <button className="task-open" {...open}>
        <span className="task-title">{t.title || 'Untitled'}{!hide?.priority && <PriorityMark priority={t.priority} />}</span>
        {(late || facts.length > 0) && <span className="task-facts">{late && <b className="overdue">{late}</b>}{late && facts.length > 0 && ', '}{facts.join(', ')}</span>}
      </button>
      {!hide?.look && (look.icon || area) && <span className="task-look" style={look.source ? { borderColor: look.color } : undefined} data-linked={!!look.source} title={[look.source, area?.name].filter(Boolean).join(', ')}>{look.icon || area?.icon}</span>}
    </div>
  )
}
