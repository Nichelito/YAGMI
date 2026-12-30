import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addStep, discardTask, editTask } from './db'
import { addDays, clock, parseTime, periodStart, placed, type Task } from './logic'
import { useApp, type Spot } from './app-context'
import { AreaChoice, Choice, count, DayPicker, Pick, Pop } from './ui'

const LENGTHS = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours'], [180, '3 hours'], [240, '4 hours']] as const

function TimeField({ task: t }: { task: Task }) {
  const { today } = useApp()
  const now = placed(t, today), shown = now.start === null ? '' : clock(now.start)
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const save = () => {
    const start = parseTime(text)
    if (text.trim() && start === null) return setText(shown)
    if (start !== now.start) void editTask(t.id, { start, ...(now.late && { day: today }) })
    setText(start === null ? '' : clock(start))
  }
  return <input className="text time" aria-label="Time" placeholder="Any time" value={text} onChange={e => setText(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') save() }} />
}

/** Everything about one task, in one place. Opens on click and on right-click. */
export function TaskPanel({ id, at, onClose }: { id: string; at: Spot; onClose: () => void }) {
  const { data, today, go, removeTask } = useApp()
  const t = data.tasks.find(x => x.id === id)
  const [title, setTitle] = useState<string | null>(null)
  const [step, setStep] = useState('')
  const name = useRef(''), seen = useRef(false)
  name.current = title ?? t?.title ?? ''
  if (t) seen.current = true
  useEffect(() => { if (seen.current && !t) onClose() })
  if (!t) return null

  const change = (c: Partial<Task>) => void editTask(t.id, c)
  const close = () => { if (!name.current.trim()) void discardTask(t.id); onClose() }
  const week = periodStart('week', today)
  const when = [['Today', today, 'day'], ['Tomorrow', addDays(today, 1), 'day'], ['This week', week, 'week'], ['Next week', addDays(week, 7), 'week'], ['No day', null, 'day']] as const
  const now = when.findIndex(([, d, s]) => d === t.day && (d === null || s === t.span))
  const steps = data.tasks.filter(x => x.projectId === t.id)
  const submitStep = (e: FormEvent) => { e.preventDefault(); if (step.trim()) { void addStep(t, step.trim()); setStep('') } }

  return (
    <Pop at={at} onClose={close} className="task-pop" label={t.title || 'New task'}>
      <input className="text title" data-autofocus={!t.title || undefined} aria-label="Name" placeholder="What needs doing?" maxLength={200} value={title ?? t.title}
        onChange={e => { setTitle(e.target.value); if (e.target.value.trim()) change({ title: e.target.value.trim() }) }} onKeyDown={e => { if (e.key === 'Enter') close() }} />
      <Choice label="Priority" value={t.priority} onPick={priority => change({ priority })}
        options={[[0, 'No priority'], [1, <><b className="priority" data-priority={1}>!</b> Low</>], [2, <><b className="priority" data-priority={2}>!!</b> Medium</>], [3, <><b className="priority" data-priority={3}>!!!</b> High</>]]} />

      {t.isProject ? (
        <div className="row"><span className="row-name">Deadline</span><DayPicker label="Deadline" value={t.day} none="None" onPick={day => change({ day })} />{t.day && <button className="quiet" onClick={() => change({ day: null })}>Remove</button>}</div>
      ) : (
        <>
          <Choice label="When" value={now} onPick={i => change({ day: when[i][1], span: when[i][2], ...(when[i][2] === 'week' || !when[i][1] ? { start: null } : {}) })} options={when.map(([text], i) => [i, text] as const)} />
          <div className="row">
            <DayPicker label="Another day" value={t.span === 'day' ? t.day : null} none="Another day" onPick={day => change({ day, span: 'day' })} />
            {t.day && t.span === 'day' && <TimeField task={t} />}
            {t.start !== null && <Pick label="Length" value={String(t.minutes)} none={`${t.minutes} min`} options={LENGTHS.map(([m, text]) => ({ id: String(m), name: text }))} onPick={m => m && change({ minutes: Number(m) })} />}
          </div>
        </>
      )}

      <AreaChoice areas={data.areas} value={t.areaId} onPick={areaId => change({ areaId })} />
      <div className="row">
        {!t.isProject && <Pick label="Project" none="No project" value={t.projectId} options={data.tasks.filter(p => p.isProject && !p.doneDay).map(p => ({ id: p.id, name: p.title || 'Untitled' }))}
          onPick={projectId => { const p = data.tasks.find(x => x.id === projectId); change({ projectId, ...(p && { areaId: t.areaId ?? p.areaId, goalId: t.goalId ?? p.goalId }) }) }} />}
        {data.goals.length > 0 && <Pick label="Goal" none="No goal" value={t.goalId} options={data.goals.map(g => ({ id: g.id, name: g.name }))} onPick={goalId => change({ goalId })} />}
      </div>

      {!t.projectId && (
        <form onSubmit={submitStep}>
          <input className="text" aria-label="Add a step" placeholder={t.isProject ? 'Add another step' : 'Add a step to make it a project'} value={step} maxLength={200} onChange={e => setStep(e.target.value)} />
        </form>
      )}
      <div className="row ends">
        <button className="danger" onClick={() => { removeTask(t); onClose() }}>Delete</button>
        {t.isProject && <button className="quiet" onClick={() => { onClose(); go('Projects') }}>{count(steps.length, 'step')} in Projects</button>}
      </div>
    </Pop>
  )
}
