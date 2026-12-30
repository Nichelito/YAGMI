import { useState, type FormEvent } from 'react'
import { addStep, addTask } from './db'
import { nameDay, type Task } from './logic'
import { useApp } from './app-context'
import { TaskRow, useOpenTask } from './TaskRow'
import { cheer, celebrate } from './feedback'

function Project({ project: p }: { project: Task }) {
  const { data, today, toggleTask } = useApp()
  const [step, setStep] = useState('')
  const open = useOpenTask(p)
  const steps = data.tasks.filter(t => t.projectId === p.id).sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay) || a.createdAt - b.createdAt)
  const done = steps.filter(t => t.doneDay).length, goal = data.goals.find(g => g.id === p.goalId), area = data.areas.find(a => a.id === p.areaId)
  const facts = [steps.length ? `${done} of ${steps.length} steps` : 'No steps yet', p.doneDay ? `finished ${nameDay(p.doneDay, today)}` : p.day ? `due ${nameDay(p.day, today)}` : '', goal ? `for ${goal.name}` : ''].filter(Boolean)
  const submit = (e: FormEvent) => { e.preventDefault(); if (step.trim()) { void addStep(p, step.trim()); setStep('') } }
  return (
    <section className="project" data-done={!!p.doneDay} data-late={!p.doneDay && !!p.day && p.day < today}>
      <button className="project-open" {...open}><h2>{area?.icon} {p.title || 'Untitled'}{p.priority > 0 && <b className="priority" data-priority={p.priority}>{'!'.repeat(p.priority)}</b>}</h2><span className="task-facts">{facts.join(', ')}</span></button>
      <div className="progress-line" role="progressbar" aria-label={`Progress of ${p.title}`} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} /></div>
      {!p.doneDay && (
        <>
          <ul className="tasks">{steps.map(t => <li key={t.id}><TaskRow task={t} hide={{ project: true }} /></li>)}</ul>
          <form className="add-line" onSubmit={submit}><input className="text" value={step} onChange={e => setStep(e.target.value)} placeholder="Next step" aria-label={`Add a step to ${p.title}`} maxLength={200} enterKeyHint="done" /></form>
        </>
      )}
      {(p.doneDay || (steps.length > 0 && done === steps.length)) && (
        <button className={p.doneDay ? 'quiet' : 'primary'} onClick={e => { toggleTask(p, e.currentTarget); if (!p.doneDay) { cheer(e.currentTarget, 3); celebrate(0.2) } }}>{p.doneDay ? 'Reopen' : 'Finish project'}</button>
      )}
    </section>
  )
}

export function Projects() {
  const { tasks } = useApp().data
  const [title, setTitle] = useState('')
  const all = tasks.filter(t => t.isProject), open = all.filter(p => !p.doneDay).sort((a, b) => (a.day ?? '9').localeCompare(b.day ?? '9') || b.priority - a.priority), done = all.filter(p => p.doneDay)
  const submit = (e: FormEvent) => { e.preventDefault(); if (title.trim()) { addTask({ title: title.trim(), isProject: true }); setTitle('') } }
  return (
    <>
      <div className="page-head"><h1>Projects</h1></div>
      <form className="add-line wide" onSubmit={submit}><input className="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Create a website" aria-label="New project" maxLength={200} /><button className="primary">Add project</button></form>
      {open.length === 0 && <p className="hint">A project is anything that takes more than one step. Adding a step to a task turns it into one too.</p>}
      <div className="projects">{open.map(p => <Project key={p.id} project={p} />)}</div>
      {done.length > 0 && <details className="finished"><summary>Finished <span>{done.length}</span></summary><div className="projects">{done.map(p => <Project key={p.id} project={p} />)}</div></details>}
    </>
  )
}
