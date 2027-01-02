import { addStep, editTask } from './db'
import { firstUp, GREY, lookOf, nameDay, shortDate, type Task } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { Grouped, ListBar, useListed } from './ListBar'
import { PendingButton, useWaiting } from './Pending'
import { Dots, PriorityMark, StartClock, TaskRow, useOpenTask } from './TaskRow'
import { Chevron, LineField, useAddLine } from './ui'

/** How many open tasks a card shows. The rest is one press away. */
const SHOWN = 3

function Project({ project: p }: { project: Task }) {
  const { data, today, toggleTask, edit, view } = useApp()
  const { text: step, setText: setStep, submit } = useAddLine(title => addStep(p, title))
  const press = useOpenTask(p), look = lookOf(data, p), steps = data.tasks.filter(t => t.projectId === p.id), open = firstUp(steps.filter(t => !t.doneDay), today), more = open.length - SHOWN
  const done = steps.length - open.length, area = data.areas.find(a => a.id === look.areaId), waiting = useWaiting(p)
  const facts = [
    p.persistent ? (steps.length ? `${steps.length - done} on the list` : 'Empty list') : steps.length ? `${done} of ${steps.length} steps` : 'No steps yet',
    p.doneDay ? `finished on ${shortDate(p.doneDay)}` : p.day ? `due ${nameDay(p.day, today)}` : '', look.source ? `for ${look.source}` : area?.name ?? '', waiting,
  ].filter(Boolean)
  return (
    <section className="project card" style={paint(look.color)} data-linked={look.color !== GREY} data-done={!!p.doneDay} data-late={!p.doneDay && !!p.day && p.day < today}>
      <div className="card-head"><button className="project-open" {...press}><h2>{p.icon} {p.title || 'Untitled'}<PriorityMark priority={p.priority} /></h2><span className="task-facts">{facts.join(', ')}</span></button>{!p.doneDay && <span className="row-signs"><StartClock link={{ table: 'tasks', id: p.id }} name={p.title || 'Untitled'} /><PendingButton task={p} /></span>}<Dots name={p.title || 'Untitled'} onEdit={() => edit('tasks', p.id)} /></div>
      {!p.persistent && <div className="progress-line" role="progressbar" aria-label={`Progress of ${p.title}`} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} /></div>}
      {!p.doneDay && (
        <>
          {more > 0 && <button className="quiet more" onClick={() => view('tasks', p.id)}>{more} more<Chevron /></button>}
          <ul className="tasks">{open.slice(0, SHOWN).map(t => <li key={t.id}><TaskRow task={t} hide={{ project: true, look: !t.override }} /></li>)}</ul>
          <form className="add-line" onSubmit={submit}><LineField value={step} onChange={e => setStep(e.target.value)} placeholder={p.persistent ? 'Add to the list' : 'Next step'} aria-label={`Add to ${p.title}`} maxLength={200} enterKeyHint="done" /></form>
        </>
      )}
      {!p.persistent && (p.doneDay || (steps.length > 0 && done === steps.length)) && (
        <button className={p.doneDay ? 'quiet' : 'primary'} onClick={e => toggleTask(p, e.currentTarget)}>{p.doneDay ? 'Reopen' : 'Finish project'}</button>
      )}
    </section>
  )
}

export function Projects() {
  const { data, today, create } = useApp(), all = data.tasks.filter(t => t.isProject), list = useListed('projects', all), open = list.filter(p => !p.doneDay)
  return (
    <>
      <div className="page-head"><h1>Projects</h1><button className="primary" onClick={() => create('projects')}>Add project</button></div>
      {all.length > 0 && <ListBar kind="projects" />}
      <Grouped kind="projects" items={open} done={list.filter(p => p.doneDay).sort((a, b) => b.doneDay!.localeCompare(a.doneDay!))} className="cards" nameOf={p => `${p.icon} ${p.title}`.trim()} render={p => <Project project={p} />} onChange={(p, change) => void editTask(p, change, today)} />
      {!open.length && <p className="hint">{all.length ? 'Nothing open here.' : 'A project is anything that takes more than one step. A persistent list, such as shopping, is never finished.'}</p>}
    </>
  )
}
