import { useState, type FormEvent } from 'react'
import { addStep, addTask } from './db'
import { lookOf, nameDay, shortDate, type Task } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { celebrate, cheer } from './feedback'
import { Filters, passes, useFilter } from './Filters'
import { PriorityMark, TaskRow, useOpenTask } from './TaskRow'
import { Choice } from './ui'

function Project({ project: p }: { project: Task }) {
  const { data, today, toggleTask } = useApp()
  const [step, setStep] = useState('')
  const open = useOpenTask(p), look = lookOf(data, p), steps = data.tasks.filter(t => t.projectId === p.id).sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay) || a.createdAt - b.createdAt)
  const done = steps.filter(t => t.doneDay).length, area = data.areas.find(a => a.id === look.areaId)
  const facts = [
    p.persistent ? (steps.length ? `${steps.length - done} on the list` : 'Empty list') : steps.length ? `${done} of ${steps.length} steps` : 'No steps yet',
    p.doneDay ? `finished on ${shortDate(p.doneDay)}` : p.day ? `due ${nameDay(p.day, today)}` : '', look.source ? `for ${look.source}` : area?.name ?? '',
  ].filter(Boolean)
  const submit = (e: FormEvent) => { e.preventDefault(); if (step.trim()) { void addStep(p, step.trim()); setStep('') } }
  return (
    <section className="project card" style={paint(look.color)} data-linked={!!look.source} data-done={!!p.doneDay} data-late={!p.doneDay && !!p.day && p.day < today}>
      <button className="project-open" {...open}><h2>{look.icon || area?.icon} {p.title || 'Untitled'}<PriorityMark priority={p.priority} /></h2><span className="task-facts">{facts.join(', ')}</span></button>
      {!p.persistent && <div className="progress-line" role="progressbar" aria-label={`Progress of ${p.title}`} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} /></div>}
      {!p.doneDay && (
        <>
          <ul className="tasks">{steps.map(t => <li key={t.id}><TaskRow task={t} hide={{ project: true, look: !t.override }} /></li>)}</ul>
          <form className="add-line" onSubmit={submit}><input className="text" value={step} onChange={e => setStep(e.target.value)} placeholder={p.persistent ? 'Add to the list' : 'Next step'} aria-label={`Add to ${p.title}`} maxLength={200} enterKeyHint="done" /></form>
        </>
      )}
      {!p.persistent && (p.doneDay || (steps.length > 0 && done === steps.length)) && (
        <button className={p.doneDay ? 'quiet' : 'primary'} onClick={e => { toggleTask(p, e.currentTarget); if (!p.doneDay) { cheer(e.currentTarget, 3); celebrate(0.2) } }}>{p.doneDay ? 'Reopen' : 'Finish project'}</button>
      )}
    </section>
  )
}

export function Projects() {
  const { data } = useApp(), [filter] = useFilter('projects')
  const [title, setTitle] = useState('')
  const [persistent, setPersistent] = useState(0)
  const all = data.tasks.filter(t => t.isProject), list = all.filter(p => passes(data, p, filter))
    .sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay) || (b.doneDay ?? '').localeCompare(a.doneDay ?? '') || Number(a.persistent) - Number(b.persistent) || (a.day ?? '9').localeCompare(b.day ?? '9') || b.priority - a.priority)
  const submit = (e: FormEvent) => { e.preventDefault(); if (title.trim()) { addTask({ title: title.trim(), isProject: true, persistent: !!persistent }); setTitle('') } }
  return (
    <>
      <div className="page-head"><h1>Projects</h1></div>
      <form className="add-line wide" onSubmit={submit}>
        <input className="text" value={title} onChange={e => setTitle(e.target.value)} placeholder={persistent ? 'Shopping list' : 'Create a website'} aria-label="New project" maxLength={200} />
        <Choice label="Kind" value={persistent} onPick={setPersistent} options={[[0, 'Project'], [1, 'Standing list']]} /><button className="primary">Add</button>
      </form>
      {all.length > 0 && <div className="filter-bar"><Filters page="projects" finished="Show finished" /></div>}
      {!list.length && <p className="hint">{all.length ? 'No projects match.' : 'A project is anything that takes more than one step. Adding a step to a task turns it into one too. A standing list, such as shopping, is never finished.'}</p>}
      <div className="cards">{list.map(p => <Project key={p.id} project={p} />)}</div>
    </>
  )
}
