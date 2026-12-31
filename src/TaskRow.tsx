import type { ReactNode } from 'react'
import { clock, frogOf, GREY, isFrog, lookOf, nameDay, placed, shortDate, type Task } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { usePress } from './press'

export const PRIORITIES = ['No priority', 'Low', 'Medium', 'High'] as const
/** Press to see a task, right-click or hold to edit it. */
export function useOpenTask(t: Task) {
  const { view, edit } = useApp()
  return usePress(() => view('tasks', t.id), () => edit('tasks', t.id))
}
export function TaskCheck({ task: t }: { task: Task }) {
  const { toggleTask } = useApp()
  return <input type="checkbox" className="check" data-priority={t.priority} checked={!!t.doneDay} aria-label={`Done: ${t.title || 'Untitled'}`} onChange={e => toggleTask(t, e.currentTarget)} />
}
export const PriorityMark = ({ priority: p }: { priority: Task['priority'] }) => (p ? <b className="priority" data-priority={p} title={`${PRIORITIES[p]} priority`} aria-label={`${PRIORITIES[p]} priority`}>{'!'.repeat(p)}</b> : null)
export const Dots = ({ name, onEdit }: { name: string; onEdit: () => void }) => (
  <button type="button" className="quiet edit" aria-label={`Edit ${name}`} title="Edit" onClick={e => { e.stopPropagation(); onEdit() }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></button>
)
/** The one thing of its day? */
export const useFrog = (t: Task) => { const { data, today } = useApp(); return isFrog(data.tasks, t, today) }
export const Frog = () => <span className="frog-mark" role="img" aria-label="The one thing" title="The one thing of its day">🐸</span>

export interface Hide { day?: boolean; project?: boolean; priority?: boolean; look?: boolean }
/** What there is to know about a task, in a few words. */
export function useTaskFacts(t: Task, hide: Hide = {}): { late: string; facts: string[] } {
  const { data, today } = useApp(), p = placed(t, today), project = data.tasks.find(x => x.id === t.projectId)
  const late = p.late && !(t.frog && p.day && frogOf(data.tasks, p.day, today)?.id === t.id)
  return {
    late: late ? `Overdue, ${shortDate(t.day!, t.day!.slice(0, 4) !== today.slice(0, 4))}` : '',
    facts: [
      p.start !== null ? clock(p.start) : '',
      !hide.day && !p.late && t.day && !t.doneDay ? (t.span === 'week' ? `week of ${shortDate(p.day!, false)}` : nameDay(t.day, today)) : '',
      !hide.day && t.doneDay ? `done ${nameDay(t.doneDay, today)}` : '',
      !hide.project && project ? project.title || 'Untitled' : '',
    ].filter(Boolean),
  }
}
/** `mark` replaces the plain frog, where it can be picked up. */
export function TaskRow({ task: t, hide, mark }: { task: Task; hide?: Hide; mark?: ReactNode }) {
  const { data, edit } = useApp(), press = useOpenTask(t), { late, facts } = useTaskFacts(t, hide), look = lookOf(data, t), area = data.areas.find(a => a.id === look.areaId), frog = useFrog(t)
  return (
    <div className="task" data-done={!!t.doneDay} data-frog={frog}>
      <TaskCheck task={t} />
      <button className="task-open" {...press}>
        <span className="task-title">{t.title || 'Untitled'}{!hide?.priority && <PriorityMark priority={t.priority} />}</span>
        {(late || facts.length > 0) && <span className="task-facts">{late && <b className="overdue">{late}</b>}{late && facts.length > 0 && ', '}{facts.join(', ')}</span>}
      </button>
      <Dots name={t.title || 'Untitled'} onEdit={() => edit('tasks', t.id)} />
      {frog && (!t.doneDay && mark ? mark : <Frog />)}
      {!hide?.look && look.color !== GREY && <i className="task-dot" style={paint(look.color)} title={[look.source, area?.name].filter(Boolean).join(', ')} />}
    </div>
  )
}
