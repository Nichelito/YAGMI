import type { MouseEvent } from 'react'
import { activity, areaScores, attention, daySummary, fireDays, goalState, lookOf, type Attention } from './logic'
import { spotOf, useApp } from './app-context'
import { DayBars, MomentumCard, Stretch } from './Bars'
import { Calendar, MomentumChart, Wheel } from './charts'
import type { Page } from './prefs'

const PAGE: Record<Attention['kind'], Page> = { task: 'tasks', project: 'projects', goal: 'goals', habit: 'today' }
const MOST = 6

export function Dashboard() {
  const { data, today, points, go, openTask } = useApp()
  const all = attention(data, today), list = all.slice(0, MOST), scores = areaScores(data, today), { done, total } = daySummary(data, today, today).all, fire = fireDays(points)
  const goals = data.goals.map(g => ({ g, s: goalState(data, g, today) })).filter(x => x.s.status !== 'reached' && x.s.status !== 'done').slice(0, 4)
  const open = (a: Attention) => (e: MouseEvent) => (a.kind === 'task' || a.kind === 'project' ? openTask(a.id, spotOf(e.currentTarget)) : go(PAGE[a.kind]))
  return (
    <div className="dashboard">
      <div className="page-head"><h1>{all.length ? `${all.length} ${all.length === 1 ? 'thing needs' : 'things need'} you` : 'All under control'}</h1></div>
      <div className="columns">
        <section>
          {list.length > 0 ? <ul className="attention">{list.map(a => <li key={a.kind + a.id} data-urgent={a.urgent}><button onClick={open(a)}><strong>{a.icon} {a.title}</strong><span>{a.why}</span></button></li>)}</ul>
            : <p className="hint">Nothing overdue, due soon or marked high priority.</p>}
          {all.length > MOST && <p className="hint">and {all.length - MOST} more in Tasks, Projects and Goals.</p>}
          <h2>Today</h2>
          <DayBars day={today} />
          <p className="hint">{total ? `${done} of ${total} done` : 'Nothing due today'}</p>
          <Stretch day={today} />
          {goals.length > 0 && (
            <>
              <h2>Goals</h2>
              <ul className="goal-lines">{goals.map(({ g, s }) => <li key={g.id} data-status={s.status}><button onClick={() => go('goals')}><span>{lookOf(data, g).icon} {g.name}</span><span className="num">{Math.round(s.portion * 100)}%</span></button><div className="progress-line"><i style={{ width: `${s.portion * 100}%` }} /></div></li>)}</ul>
            </>
          )}
        </section>
        <section>
          <h2>Balance</h2>
          {scores.length >= 3 ? <Wheel scores={scores} /> : <ul className="goal-lines">{scores.map(s => <li key={s.area.id}><p>{s.area.icon} {s.area.name} <span className="num">{s.score ?? 0}%</span></p><div className="progress-line"><i style={{ width: `${s.score ?? 0}%` }} /></div></li>)}</ul>}
          <p className="hint">How much of your planned habits you kept in each area, over the last 30 days.</p>
        </section>
      </div>
      <div className="columns">
        {points.length > 0 && (
          <section>
            <h2>Momentum</h2>
            <MomentumCard />
            <dl className="facts fire" data-lit={fire.current > 0}>
              {[[fire.current, 'days on fire now'], [fire.best, 'personal best'], [fire.total, 'in total']].map(([n, name], i) => <div key={name}><dt>{name}</dt><dd>{i === 0 && '🔥 '}{n}</dd></div>)}
            </dl>
            <MomentumChart points={points.slice(-60)} />
          </section>
        )}
        <section><h2>What you finished</h2><Calendar today={today} values={activity(data)} scale={n => (n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 9 ? 3 : 4)} caption={(n, day) => `${n} finished ${day}`} hint="A stronger colour means more finished." /></section>
      </div>
    </div>
  )
}
