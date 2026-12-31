import { editGoal, reopenGoal } from './db'
import { feedsNow, GREY, lookOf, type Goal } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { GoalActions, GoalProgress, useGoal } from './GoalParts'
import { Grouped, ListBar, useListed } from './ListBar'
import { usePress } from './press'
import { Dots } from './TaskRow'
import { count } from './ui'

function GoalCard({ goal: g }: { goal: Goal }) {
  const { data, view, edit } = useApp(), { s } = useGoal(g), look = lookOf(data, g), press = usePress(() => view('goals', g.id), () => edit('goals', g.id))
  const linked = data.tasks.filter(t => t.goalId === g.id && !t.persistent), fed = data.habits.filter(h => feedsNow(h, g.id))
  const facts = [fed.length && `Counted by ${fed.map(h => h.name).join(', ')}`, linked.length && `${linked.filter(t => t.doneDay).length} of ${count(linked.length, 'linked task')} done`].filter(Boolean)
  return (
    <section className="goal card" style={paint(look.color)} data-status={s.status} data-linked={look.color !== GREY}>
      <div className="card-head"><button className="project-open" {...press}><h3>{g.icon} {g.name}</h3></button><Dots name={g.name} onEdit={() => edit('goals', g.id)} /></div>
      <GoalProgress goal={g} />
      {facts.length > 0 && <p className="hint">{facts.join('. ')}</p>}
      {g.doneDay ? <button className="quiet" onClick={() => void reopenGoal(g)}>Reopen</button> : <GoalActions goal={g} />}
    </section>
  )
}

export function Goals() {
  const { data: { goals }, create } = useApp(), list = useListed('goals', goals), open = list.filter(g => !g.doneDay)
  return (
    <>
      <div className="page-head"><h1>Goals</h1><button className="primary" onClick={() => create('goals')}>Add goal</button></div>
      {goals.length === 0 ? <p>A goal has a number to reach and a date. Update the number as you go, or let a habit do it, and you will see if you are on pace.</p> : <ListBar kind="goals" />}
      <Grouped kind="goals" items={open} done={list.filter(g => g.doneDay).sort((a, b) => b.doneDay!.localeCompare(a.doneDay!))} className="cards" nameOf={g => `${g.icon} ${g.name}`.trim()} render={g => <GoalCard goal={g} />} onChange={(g, change) => void editGoal(g.id, change)} />
      {goals.length > 0 && !open.length && <p className="hint">Nothing open here.</p>}
    </>
  )
}
