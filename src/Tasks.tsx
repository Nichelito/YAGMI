import { useState, type ReactNode } from 'react'
import { addTask, editTask } from './db'
import { goalOf, lookOf, visionOf, withId, type Task } from './logic'
import { useApp } from './app-context'
import { Grouped, ListBar, useList, useListed } from './ListBar'
import { PendingButton, useWaiting } from './Pending'
import { COLUMNS, setPrefs, usePrefs, type Column } from './prefs'
import { Dots, Frog, PRIORITIES, PriorityMark, StartClock, TaskCheck, useFrog, useOpenTask, useTaskFacts } from './TaskRow'
import { Chevron, Choices, LineField, PopButton, useAddLine } from './ui'

const NAMES: Record<Column, string> = { due: 'Due date', priority: 'Priority', area: 'Area', vision: 'Vision', goal: 'Goal', project: 'Project' }

function Line({ task: t, show }: { task: Task; show: Column[] }) {
  const { data, edit } = useApp(), press = useOpenTask(t), area = data.areas.find(a => a.id === lookOf(data, t).areaId), { late, facts } = useTaskFacts(t, { project: true }), frog = useFrog(t), waiting = useWaiting(t)
  const cell: Record<Column, ReactNode> = {
    due: late ? <b className="overdue">{late}</b> : facts.filter(f => f !== waiting).join(', '), priority: t.priority ? <><PriorityMark priority={t.priority} /> {PRIORITIES[t.priority]}</> : '',
    area: area && `${area.icon} ${area.name}`, vision: visionOf(data, t)?.name, goal: goalOf(data, t)?.name, project: withId(data.tasks, t.projectId)?.title,
  }
  return (
    <div className="task-line" data-done={!!t.doneDay} data-frog={frog} data-pending={!!waiting}>
      <TaskCheck task={t} />
      <button className="task-open" {...press}><span className="task-title">{t.title || 'Untitled'}{frog && <> <Frog /></>}{waiting && <small className="waiting">{t.pending ? '' : '⏳ '}{waiting}</small>}</span></button>
      {!t.doneDay && <span className="row-signs"><StartClock link={{ table: 'tasks', id: t.id }} name={t.title || 'Untitled'} /><PendingButton task={t} /></span>}
      <Dots name={t.title || 'Untitled'} onEdit={() => edit('tasks', t.id)} />
      {COLUMNS.filter(c => show.includes(c)).map(c => <span key={c} className="task-cell" data-column={c} title={NAMES[c]}>{cell[c]}</span>)}
    </div>
  )
}
/** The names above the columns. Pressing one sorts by it, pressing it again turns the order around. */
function Head({ show }: { show: Column[] }) {
  const { query: { sort }, set } = useList('tasks'), first = sort[0]
  const head = (id: string, name: string) => {
    const on = first?.field === id
    return <button className={id === 'name' ? 'head-name' : 'task-cell'} data-column={id} key={id} aria-label={`Sort by ${name}`} data-on={on} onClick={() => set({ sort: [{ field: id, down: on && !first.down }, ...sort.filter(o => o.field !== id)].slice(0, 3) })}>{name}{on && (first.down ? ' ↑' : ' ↓')}</button>
  }
  return <div className="task-line task-heads">{head('name', 'Name')}{COLUMNS.filter(c => show.includes(c)).map(c => head(c, NAMES[c]))}</div>
}

export function Tasks() {
  const { data, today, create } = useApp(), { columns } = usePrefs(), { text, setText, submit } = useAddLine(title => addTask({ title })), [search, setSearch] = useState('')
  const words = search.trim().toLowerCase(), all = data.tasks.filter(t => !t.isProject), list = useListed('tasks', all).filter(t => t.title.toLowerCase().includes(words))
  const open = list.filter(t => !t.doneDay), done = list.filter(t => t.doneDay).sort((a, b) => b.doneDay!.localeCompare(a.doneDay!))
  return (
    <>
      <div className="page-head"><h1>Tasks</h1><button className="primary" onClick={() => create('tasks')}>Add task</button></div>
      <form className="add-line" onSubmit={submit}><LineField value={text} onChange={e => setText(e.target.value)} placeholder="Or type it here and press Enter" aria-label="New task" maxLength={200} enterKeyHint="done" /></form>
      <ListBar kind="tasks">
        <PopButton label="Choose the columns" className="pick" panel="editor-pop" button={<><span>Columns</span><Chevron /></>}>{() => <Choices label="Columns" value={columns} options={COLUMNS.map(c => [c, NAMES[c]] as const)} onPick={c => setPrefs({ columns: c })} />}</PopButton>
        <input className="text search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search tasks" />
      </ListBar>
      {open.length > 0 && <Head show={columns} />}
      <Grouped kind="tasks" items={open} done={done} className="task-lines" nameOf={t => t.title || 'Untitled'} render={t => <Line task={t} show={columns} />} onChange={(t, change) => void editTask(t, change, today)} />
      {!open.length && <p className="hint">{all.length ? 'Nothing open here.' : 'No tasks yet. Add your first one above.'}</p>}
    </>
  )
}
