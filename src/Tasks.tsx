import { useState, type FormEvent } from 'react'
import { addTask } from './db'
import { addDays, lookOf, nameDay, placed, type Task } from './logic'
import { useApp } from './app-context'
import { Filters, passes, useFilter } from './Filters'
import { setPrefs, usePrefs, type Column } from './prefs'
import { PRIORITIES, PriorityMark, TaskCheck, useOpenTask, useTaskFacts } from './TaskRow'
import { Choices, Chevron, Pick, PopButton } from './ui'

const SORTS = [['due', 'Due date'], ['priority', 'Priority'], ['newest', 'Newest'], ['name', 'Name']] as const
const SHOW: readonly (readonly [Column, string])[] = [['due', 'Due date'], ['priority', 'Priority'], ['area', 'Area'], ['link', 'Vision or goal'], ['project', 'Project']]

function Line({ task: t, show }: { task: Task; show: Column[] }) {
  const { data } = useApp(), open = useOpenTask(t), look = lookOf(data, t), area = data.areas.find(a => a.id === look.areaId), { late, facts } = useTaskFacts(t, { project: true })
  const goal = data.goals.find(g => g.id === (data.tasks.find(p => p.id === t.projectId)?.goalId ?? t.goalId)), project = data.tasks.find(p => p.id === t.projectId)
  const cell: Record<Column, React.ReactNode> = {
    due: late ? <b className="overdue">{late}</b> : facts.join(', '), priority: t.priority ? <><PriorityMark priority={t.priority} /> {PRIORITIES[t.priority]}</> : '',
    area: area && `${area.icon} ${area.name}`, link: goal?.name ?? (t.projectId ? '' : look.source), project: project?.title,
  }
  return (
    <li className="task-line" data-done={!!t.doneDay} {...open}>
      <span onClick={e => e.stopPropagation()}><TaskCheck task={t} /></span>
      <button className="task-title">{t.title || 'Untitled'}</button>
      {SHOW.filter(([c]) => show.includes(c)).map(([c, name]) => <span key={c} className="task-cell" data-column={c} title={name}>{cell[c]}</span>)}
    </li>
  )
}

export function Tasks() {
  const { data, today } = useApp(), { taskList: view } = usePrefs(), [filter] = useFilter('tasks')
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const words = search.trim().toLowerCase(), day = (t: Task) => placed(t, today).day ?? '9'
  const by: Record<typeof view.sort, (a: Task, b: Task) => number> = {
    due: (a, b) => (a.day ?? '9').localeCompare(b.day ?? '9') || b.priority - a.priority, priority: (a, b) => b.priority - a.priority || day(a).localeCompare(day(b)),
    newest: (a, b) => b.createdAt - a.createdAt, name: (a, b) => a.title.localeCompare(b.title),
  }
  const list = data.tasks.filter(t => !t.isProject && passes(data, t, filter) && (!words || t.title.toLowerCase().includes(words))).sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay) || by[view.sort](a, b))
  // By date the list reads best in stretches of time. Otherwise it is one list.
  const stretch = (t: Task) => (t.doneDay ? 'Finished' : !t.day ? 'No day yet' : placed(t, today).late ? 'Overdue' : t.span === 'week' ? 'Some time this week or later' : t.day <= addDays(today, 1) ? `${nameDay(t.day, today)[0].toUpperCase()}${nameDay(t.day, today).slice(1)}` : t.day <= addDays(today, 7) ? 'Next 7 days' : 'Later')
  const groups = view.sort === 'due' ? [...new Set(['Overdue', 'Today', 'Tomorrow', 'Next 7 days', 'Some time this week or later', 'Later', 'No day yet', 'Finished'])].map(name => [name, list.filter(t => stretch(t) === name)] as const).filter(([, l]) => l.length) : [['', list] as const]
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { addTask({ title: text.trim() }); setText('') } }
  return (
    <>
      <div className="page-head"><h1>Tasks</h1></div>
      <form className="add-line" onSubmit={submit}><input className="text" value={text} onChange={e => setText(e.target.value)} placeholder="Type anything, press Enter" aria-label="New task" maxLength={200} enterKeyHint="done" /></form>
      <div className="filter-bar">
        <Filters page="tasks" finished="Show finished" />
        <div className="filters">
          <Pick label="Sort by" none="Due date" value={view.sort === 'due' ? null : view.sort} options={SORTS.slice(1).map(([id, name]) => ({ id, name }))} onPick={s => setPrefs({ taskList: { ...view, sort: (s ?? 'due') as typeof view.sort } })} />
          <PopButton label="Choose what to show" className="pick" button={<><span>Show</span><Chevron /></>}>{() => <Choices label="Show" value={view.show} options={SHOW} onPick={show => setPrefs({ taskList: { ...view, show } })} />}</PopButton>
          <input className="text search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search tasks" />
        </div>
      </div>
      {groups.map(([name, l]) => <section key={name} className="task-group">{name && <h2 data-late={name === 'Overdue'}>{name} <span>{l.length}</span></h2>}<ul className="task-lines">{l.map(t => <Line key={t.id} task={t} show={view.show} />)}</ul></section>)}
      {!list.length && <p className="hint">{data.tasks.length ? 'No tasks match.' : 'No tasks yet. Add your first one above.'}</p>}
    </>
  )
}
