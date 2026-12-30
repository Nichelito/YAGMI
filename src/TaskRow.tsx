import type { MouseEvent } from 'react'
import { clock, nameDay, placed, type Task } from './logic'
import { spotOf, useApp } from './app-context'

export const PRIORITIES = ['No priority', 'Low', 'Medium', 'High'] as const
/** Opens the task panel where the pointer is, on click and right-click alike. */
export function useOpenTask(t: Task) {
  const { openTask } = useApp()
  const at = (e: MouseEvent) => (e.clientX || e.clientY ? { left: e.clientX, top: e.clientY, bottom: e.clientY } : spotOf(e.currentTarget))
  return { onClick: (e: MouseEvent) => openTask(t.id, at(e)), onContextMenu: (e: MouseEvent) => { e.preventDefault(); openTask(t.id, at(e)) } }
}

export function Check({ task: t }: { task: Task }) {
  const { toggleTask } = useApp()
  // Presses on the box should tick, not drag.
  return <input type="checkbox" className="check" data-priority={t.priority} checked={!!t.doneDay} aria-label={`Done: ${t.title || 'Untitled'}`}
    onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()} onChange={e => toggleTask(t, e.currentTarget)} />
}

/** What there is to know about a task, in a few words. */
export function useTaskFacts(t: Task, hide: { day?: boolean; project?: boolean } = {}): string[] {
  const { data, today } = useApp()
  const p = placed(t, today), project = data.tasks.find(x => x.id === t.projectId)
  return [
    p.late ? `from ${nameDay(t.day!, today)}` : '',
    p.start !== null ? clock(p.start) : '',
    !hide.day && !p.late && t.day && !t.doneDay ? (t.span === 'week' ? `week of ${nameDay(t.day, today)}` : nameDay(t.day, today)) : '',
    !hide.project && project ? project.title || 'Untitled' : '',
  ].filter(Boolean)
}

export function TaskRow({ task: t, hide }: { task: Task; hide?: { day?: boolean; project?: boolean } }) {
  const { data } = useApp()
  const open = useOpenTask(t), facts = useTaskFacts(t, hide), area = data.areas.find(a => a.id === t.areaId)
  return (
    <div className="task" data-done={!!t.doneDay}>
      <Check task={t} />
      <button className="task-open" {...open}>
        <span className="task-title">{t.title || 'Untitled'}{t.priority > 0 && <b className="priority" data-priority={t.priority} title={`${PRIORITIES[t.priority]} priority`} aria-label={`${PRIORITIES[t.priority]} priority`}>{'!'.repeat(t.priority)}</b>}</span>
        {facts.length > 0 && <span className="task-facts">{facts.join(', ')}</span>}
      </button>
      {area && <span title={area.name} role="img" aria-label={area.name}>{area.icon}</span>}
    </div>
  )
}
