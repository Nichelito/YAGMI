import { Fragment, useState, type ReactNode } from 'react'
import { addStep, connectHabit, editVision, moveAll, reopenGoal } from './db'
import {
  addDays, addsUp, clock, feedsNow, firstUp, goalIcon, goalOf, goalSeries, goalState, habitRate, longDate, lookOf, MOMENTS, momentum, nameDay, openUnder, ownOf, placed, range, ruleNow, shortDate, standing, streak, total, visionOf,
  type Goal, type Habit, type Task, type Vision,
} from './logic'
import { useApp, type Kind, type Preset, type Table } from './app-context'
import { AmountChart, Calendar, GoalChart, MomentumChart } from './charts'
import { paint } from './colors'
import { GoalActions, GoalProgress, useGoal } from './GoalParts'
import { howOften } from './HabitLine'
import { ItemNotes } from './NotePop'
import { PendingButton, pendingFact, useWaiting } from './Pending'
import { Frog, PRIORITIES, StartClock, TaskCheck, TaskRow, useFrog } from './TaskRow'
import { TimeSpent } from './TimeSpent'
import { count, Finished, LineField, linkOptions, Modal, number, Pick, readLink, useAddLine } from './ui'
import { cover, HELP, useImage } from './Vision'

const percent = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`)

/** What something belongs to, from the top down. Every part opens. */
function Parents({ of: x }: { of: Goal | Habit | Task }) {
  const { data, view } = useApp(), vision = visionOf(data, x), goal = 'goalId' in x ? goalOf(data, x) : null, project = 'projectId' in x && data.tasks.find(t => t.id === x.projectId), area = data.areas.find(a => a.id === lookOf(data, x).areaId)
  const parts = [vision && { table: 'visions' as const, id: vision.id, text: `${vision.icon} ${vision.name}` }, goal && { table: 'goals' as const, id: goal.id, text: `${goalIcon(goal)} ${goal.name}` }, project && { table: 'tasks' as const, id: project.id, text: `${project.icon} ${project.title}` }].filter(p => !!p)
  return <p className="parents">{area && <span>{area.icon} {area.name}</span>}{parts.map((p, i) => <Fragment key={p.id}>{(i > 0 || area) && <i aria-hidden="true">›</i>}<button onClick={() => view(p.table, p.id)}>{p.text}</button></Fragment>)}</p>
}

const HabitChild = ({ habit: h }: { habit: Habit }) => {
  const { data, today, view } = useApp(), run = streak(h, ownOf(data.checkins, h.id), today)
  return <button className="child" onClick={() => view('habits', h.id)}><span>{h.icon} {h.name}</span><span className="hint">{run.current > 1 ? `🔥 ${count(run.current, run.unit)}` : howOften(h)}</span></button>
}
const ProjectChild = ({ project: p }: { project: Task }) => {
  const { data, view } = useApp(), steps = data.tasks.filter(t => t.projectId === p.id), done = steps.filter(t => t.doneDay).length
  return <button className="child" data-done={!!p.doneDay} onClick={() => view('tasks', p.id)}><span className="task-title">{p.icon} {p.title || 'Untitled'}</span><span className="hint">{p.persistent ? `${steps.length - done} on the list` : steps.length ? `${done} of ${count(steps.length, 'step')}` : 'No steps yet'}</span></button>
}
const GoalChild = ({ goal: g }: { goal: Goal }) => {
  const { data, today, view } = useApp(), s = goalState(data, g, today)
  return <button className="child" data-status={s.status} onClick={() => view('goals', g.id)}><span>{g.icon} {g.name}</span><span className="hint num">{s.status === 'done' ? 'Completed' : `${Math.round(s.portion * 100)}%`}</span><div className="progress-line"><i style={{ width: `${s.portion * 100}%` }} /></div></button>
}

/** What is directly linked to a goal or a vision, a way to add to it, and a way to move it elsewhere. */
function Children({ of, moving: start, closed }: { of: { goalId: string } | { visionId: string }; moving: boolean; closed: boolean }) {
  const { data, today, create, notify } = useApp(), [moving, setMoving] = useState(start), vision = 'visionId' in of, id = vision ? of.visionId : of.goalId
  const here = (x: { visionId: string | null; goalId?: string | null }) => (vision ? x.visionId === id && !x.goalId : x.goalId === id)
  const goals = vision ? data.goals.filter(here) : [], habits = data.habits.filter(here), tasks = data.tasks.filter(t => !t.projectId && here(t)), under = openUnder(data, of), n = under.goals.length + under.habits.length + under.tasks.length
  const options = linkOptions(data).filter(o => o.id !== `${vision ? 'v' : 'g'}:${id}`), only = (l: typeof options) => l.filter(o => o.group === 'Visions')
  const move = (u: Partial<typeof under>, text: string) => (to: string | null) => {
    if (!to) return
    const name = options.find(o => o.id === to)?.name
    void moveAll({ goals: [], habits: [], tasks: [], ...u }, readLink(to), data, today).then(undo => notify({ text: `Moved ${text} to “${name}”`, undo }))
    if (u === under) setMoving(false)
  }
  const row = (key: string, child: ReactNode, u: Partial<typeof under>, text: string, open: boolean) => (
    <li key={key} className="child-row">{child}{moving && open && <Pick label={`Move ${text}`} action none="Move to…" value={null} options={u.goals ? only(options) : options} onPick={move(u, text)} />}</li>
  )
  const list = (name: string, rows: ReactNode[]) => rows.length > 0 && <><h3>{name}</h3><ul className="children">{rows}</ul></>
  const projects = tasks.filter(t => t.isProject), single = tasks.filter(t => !t.isProject), add = (kind: Kind, name: string) => <button className="quiet add" onClick={() => create(kind, of as Preset)}>+ {name}</button>
  const section = (done: boolean) => (
    <>
      {list('Goals', goals.filter(g => !!g.doneDay === done).map(g => row(g.id, <GoalChild goal={g} />, { goals: [g] }, `“${g.name}”`, !done)))}
      {list('Projects', projects.filter(p => !!p.doneDay === done).map(p => row(p.id, <ProjectChild project={p} />, { tasks: [p] }, `“${p.title}”`, !done)))}
      {list('Tasks', single.filter(t => !!t.doneDay === done).map(t => row(t.id, <TaskRow task={t} hide={{ look: true }} />, { tasks: [t] }, `“${t.title}”`, !done)))}
      {!done && list('Habits', habits.map(h => row(h.id, <HabitChild habit={h} />, { habits: [h] }, `“${h.name}”`, true)))}
    </>
  )
  const finished = goals.filter(g => g.doneDay).length + tasks.filter(t => t.doneDay).length
  return (
    <div className="serves">
      {moving && n > 0 && <div className="moving"><p>{n === 1 ? 'One open item is' : `${n} open items are`} linked here.</p>{options.length > 0 ? <Pick label="Move all" action none="Move all to…" value={null} options={under.goals.length ? only(options) : options} onPick={move(under, count(n, 'item'))} /> : <p className="hint">There is no other vision or goal to move them to yet.</p>}</div>}
      {section(false)}
      {!closed && <div className="row adds">{vision && add('goals', 'Goal')}{add('projects', 'Project')}{add('tasks', 'Task')}{add('habits', 'Habit')}{n > 0 && options.length > 0 && <button className="quiet move-toggle" aria-pressed={moving} onClick={() => setMoving(!moving)}>{moving ? 'Done moving' : 'Move…'}</button>}</div>}
      {finished > 0 && <Finished label={<>Completed <span>{finished}</span></>} items={[]}>{() => section(true)}</Finished>}
    </div>
  )
}

function GoalView({ goal: g, moving }: { goal: Goal; moving: boolean }) {
  const { data, today, notify } = useApp(), { s } = useGoal(g), free = data.habits.filter(h => !feedsNow(h, g.id)), fed = data.habits.filter(h => feedsNow(h, g.id))
  return (
    <>
      <div className="goal" data-status={s.status}><GoalProgress goal={g} /></div>
      <GoalChart goal={g} series={goalSeries(data, g, today)} today={today} />
      {s.status === 'done' ? <button className="quiet" onClick={() => void reopenGoal(g)}>Reopen</button> : <GoalActions goal={g} />}
      {s.status !== 'done' && (fed.length > 0 || free.length > 0) && (
        <div className="row feeds">
          {fed.length > 0 && <span className="hint">Counted by {fed.map(h => `${h.icon} ${h.name}`).join(', ')}</span>}
          {free.length > 0 && <Pick label="Let a habit count towards this goal" action none="+ Count a habit" value={null} options={free.map(h => ({ id: h.id, name: h.name, icon: h.icon }))}
            onPick={id => { const h = data.habits.find(x => x.id === id); if (h) { void connectHabit(h, g, today); notify({ text: `“${h.name}” now counts towards “${g.name}”` }) } }} />}
        </div>
      )}
      <Children of={{ goalId: g.id }} moving={moving} closed={!!g.doneDay} />
    </>
  )
}

function HabitView({ habit: h }: { habit: Habit }) {
  const { data, today, own: ownOf } = useApp(), r = ruleNow(h)
  const own = ownOf(h), run = streak(h, own, today), sum = total(h, own), m = r.measure, entries = [...own.values()], sums = addsUp(r), moment = MOMENTS.find(x => x[0] === h.moment)!
  const facts = [[count(run.current, run.unit), 'Streak now'], [count(run.best, run.unit), 'Best streak'], [`${number(sum.n)} ${sum.unit}`, 'Since you started'], [percent(habitRate(h, own, today)), 'Kept, last 30 days']]
  return (
    <>
      <p className="hint">{[r.must ? 'Must' : 'Nice-to', howOften(h), h.moment !== 'any' && `${moment[1]} ${moment[2]}`, `since ${shortDate(h.createdDay)}`].filter(Boolean).join(' · ')}</p>
      <dl className="facts">{facts.map(([v, name]) => <div key={name}><dt>{name}</dt><dd>{v}</dd></div>)}</dl>
      {m && <><h3>Amount per day</h3><AmountChart target={sums ? null : m.target} unit={m.unit} days={range(addDays(today, -29), today).map(day => ({ day, amount: own.get(day)?.amount ?? 0 }))} /></>}
      <h3>Momentum of this habit alone</h3>
      <MomentumChart points={momentum([h], data.checkins, today).slice(-60)} />
      <h3>Days</h3>
      <Calendar today={today} values={new Map(entries.map(c => [c.day, standing(h, own, c.day).level + 1]))} scale={n => [0, 1, 2, 3, 4][n]}
        caption={(n, day) => `${['Nothing', sums ? 'Started' : 'Not quite enough', 'Commit', m ? 'Target' : 'Done', 'Bonus'][n]} ${day}`} hint={m?.levels ? 'A stronger colour is a higher level.' : 'Coloured days are done.'} />
    </>
  )
}

function TaskView({ task: t }: { task: Task }) {
  const { data, today, toggleTask } = useApp(), waiting = useWaiting(t), line = useAddLine(title => addStep(t, title))
  const p = placed(t, today), steps = data.tasks.filter(x => x.projectId === t.id), open = firstUp(steps.filter(x => !x.doneDay), today), finished = steps.filter(x => x.doneDay).sort((a, b) => b.doneDay!.localeCompare(a.doneDay!) || b.updatedAt - a.updatedAt), done = finished.length
  const rows = (list: Task[]) => <ul className="children">{list.map(x => <li key={x.id}><TaskRow task={x} hide={{ project: true, look: !x.override }} /></li>)}</ul>
  const name = (d: string) => { const n = nameDay(d, today); return n[0].toUpperCase() + n.slice(1) }
  const facts = [
    t.doneDay ? `Done on ${shortDate(t.doneDay)}` : t.isProject ? (t.persistent ? 'Persistent list' : t.day && `Due ${nameDay(t.day, today)}`) : !t.day ? 'No day yet' : p.late ? `Overdue since ${nameDay(t.day, today)}` : t.span === 'week' ? `Some time in the week of ${shortDate(p.day!, false)}` : [name(t.day), t.start !== null && `${clock(t.start)} – ${clock(t.start + t.minutes)}`].filter(Boolean).join(', '),
    t.priority && `${PRIORITIES[t.priority]} priority`, `added on ${longDate(new Date(t.createdAt - new Date(t.createdAt).getTimezoneOffset() * 60_000).toISOString().slice(0, 10))}`,
  ].filter(Boolean)
  return (
    <>
      <p className="hint" data-late={p.late && !t.doneDay}>{facts.join(' · ')}</p>
      {waiting && <p className="pending-line">{t.pending ? [pendingFact(t.pending, today), waiting !== 'pending' && waiting].filter(Boolean).join(', ') : '⏳ Its project is pending'}</p>}
      {t.isProject && !t.persistent && steps.length > 0 && <div className="progress-line" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{ width: `${(done / steps.length) * 100}%` }} /></div>}
      {open.length > 0 && rows(open)}
      {!t.projectId && !t.doneDay && <form className="add-line" onSubmit={line.submit}><LineField aria-label="Add a step" placeholder={t.persistent ? 'Add to the list' : t.isProject ? 'Next step' : 'Add a step, to make it a project'} value={line.text} maxLength={200} onChange={e => line.setText(e.target.value)} /></form>}
      {done > 0 && <Finished label={<>Completed <span>{done}</span></>} items={finished}>{rows}</Finished>}
      {t.isProject && !t.persistent && (t.doneDay || (steps.length > 0 && done === steps.length)) && <button className={t.doneDay ? 'quiet' : 'primary'} onClick={e => toggleTask(t, e.currentTarget)}>{t.doneDay ? 'Reopen' : 'Finish project'}</button>}
    </>
  )
}

function VisionView({ vision: v, moving }: { vision: Vision | null; moving: boolean }) {
  const { data, complete } = useApp(), me = data.profile, x = v ?? me!, area = v && data.areas.find(a => a.id === v.areaId)
  return (
    <>
      {area && <p className="hint">{area.icon} {area.name}</p>}
      {!v && <p className="statement">{me!.statement}</p>}
      {v?.doneDay && <p className="goal-stage">✓ Achieved on {shortDate(v.doneDay)}</p>}
      {x.text ? x.text.split(/\n{2,}/).map((p, i) => <p key={i} className="story-text">{p}</p>) : <p className="hint">Nothing written yet. {HELP[0]}</p>}
      {v && <Children of={{ visionId: v.id }} moving={moving} closed={!!v.doneDay} />}
      {v && <div className="row story-end">{v.doneDay ? <button className="quiet" onClick={() => void editVision(v.id, { doneDay: null })}>Not achieved after all</button> : <button className="secondary" onClick={e => complete('visions', v.id, e.currentTarget)}>I achieved this</button>}</div>}
    </>
  )
}

/** The window that shows one item. What it is linked to opens in the same window. */
export function ViewWindow({ table, id, moving, deeper, close }: { table: Table; id: string; moving: boolean; deeper: boolean; close: () => void }) {
  const { data, edit, back } = useApp(), vision = table === 'visions' ? (data.visions.find(v => v.id === id) ?? null) : null, story = table === 'visions'
  const goal = table === 'goals' ? data.goals.find(g => g.id === id) : undefined, habit = table === 'habits' ? data.habits.find(h => h.id === id) : undefined, task = table === 'tasks' ? data.tasks.find(t => t.id === id) : undefined
  const item = goal ?? habit ?? task, picture = useImage(story ? (id === 'me' ? data.profile?.image : vision?.image) ?? null : null)
  const color = item ? lookOf(data, item).color : (vision?.color || (id === 'me' && data.profile?.color) || '#7a3fe0'), icon = story ? (vision?.icon ?? data.profile?.icon) : item?.icon, name = goal?.name ?? habit?.name ?? task?.title ?? vision?.name ?? 'Your life statement'
  const open = !!habit || (!!(goal ?? task ?? vision) && !(goal ?? task ?? vision)!.doneDay)
  return (
    <Modal name={name} onClose={close} className={`view-window ${story ? 'story' : ''}`}>
      {shut => (
        <article style={paint(color)}>
          {story && <div className="story-cover" style={cover(picture)} data-plain={!picture} />}
          <div className={story ? 'story-body' : 'view-body'}>
            {story && <span className="story-icon">{icon}</span>}
            <div className="view-bar">
              {deeper && <button className="nav-arrow quiet" aria-label="Back" title="Back" onClick={back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg></button>}
              {item ? <Parents of={item} /> : <span className="parents" />}
              {open && <StartClock always link={{ table, id }} name={name || 'this'} />}{task && <PendingButton task={task} always />}
              <button className="quiet" onClick={() => edit(table, id)}>Edit</button><button className="quiet" autoFocus onClick={shut}>Close</button>
            </div>
            {id !== 'me' && <h2 className="view-title">{task && !task.isProject && <TaskCheck task={task} />}<span data-done={!!task?.doneDay}><span className="task-title">{!story && icon} {name || 'Untitled'}</span></span>{task && <FrogOf task={task} />}</h2>}
            {goal && <GoalView goal={goal} moving={moving} />}{habit && <HabitView habit={habit} />}{task && <TaskView task={task} />}{story && <VisionView vision={vision} moving={moving} />}
            {(item || vision) && <TimeSpent link={{ table, id }} />}
            {(item || vision) && <ItemNotes link={{ table, id }} name={name} />}
          </div>
        </article>
      )}
    </Modal>
  )
}
const FrogOf = ({ task }: { task: Task }) => (useFrog(task) ? <Frog /> : null)
