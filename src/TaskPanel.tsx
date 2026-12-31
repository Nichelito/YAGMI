import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addStep, discardTask } from './db'
import { addDays, clock, parseTime, placed, weekOf, type Task } from './logic'
import { useApp, type Spot } from './app-context'
import { LookFields } from './LookFields'
import { AreaPick, Choice, count, DayPicker, linkId, linkOptions, Pick, Pop, readLink } from './ui'

const LENGTHS = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours'], [180, '3 hours'], [240, '4 hours']] as const

function TimeField({ task: t }: { task: Task }) {
  const { today, changeTask } = useApp()
  const now = placed(t, today), shown = now.start === null ? '' : clock(now.start)
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const save = () => {
    const start = parseTime(text)
    if (text.trim() && start === null) return setText(shown)
    if (start !== now.start) changeTask(t, { start, ...(now.late && { day: today }) })
    setText(start === null ? '' : clock(start))
  }
  return <input className="text time" aria-label="Time" placeholder="Any time" value={text} onChange={e => setText(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') save() }} />
}

/** Everything about one task, in one place. Opens on click and on right-click. */
export function TaskPanel({ id, at, onClose }: { id: string; at: Spot; onClose: () => void }) {
  const { data, today, go, removeTask, changeTask } = useApp()
  const t = data.tasks.find(x => x.id === id)
  const [title, setTitle] = useState<string | null>(null)
  const [step, setStep] = useState('')
  const name = useRef(''), seen = useRef(false)
  name.current = title ?? t?.title ?? ''
  if (t) seen.current = true
  useEffect(() => { if (seen.current && !t) onClose() })
  if (!t) return null

  const change = (c: Partial<Task>) => changeTask(t, c)
  const close = () => { if (!name.current.trim()) void discardTask(t.id); onClose() }
  const week = weekOf(today)
  const when = [['Today', today, 'day'], ['Tomorrow', addDays(today, 1), 'day'], ['This week', week, 'week'], ['Next week', addDays(week, 7), 'week'], ['No day', null, 'day']] as const
  const now = when.findIndex(([, d, s]) => (t.span === 'week' && t.day ? s === 'week' && d === weekOf(t.day) : s === 'day' && d === t.day))
  const steps = data.tasks.filter(x => x.projectId === t.id), linked = !!(t.projectId || t.goalId || t.visionId)
  const submitStep = (e: FormEvent) => { e.preventDefault(); if (step.trim()) { void addStep(t, step.trim()); setStep('') } }

  return (
    <Pop at={at} onClose={close} className="task-pop" label={t.title || 'New task'}>
      <input className="text title" data-autofocus={!t.title || undefined} aria-label="Name" placeholder="What needs doing?" maxLength={200} value={title ?? t.title}
        onChange={e => { setTitle(e.target.value); if (e.target.value.trim()) change({ title: e.target.value.trim() }) }} onKeyDown={e => { if (e.key === 'Enter') close() }} />
      <Choice label="Priority" value={t.priority} onPick={priority => change({ priority })}
        options={[[0, 'No priority'], [1, <><b className="priority" data-priority={1}>!</b> Low</>], [2, <><b className="priority" data-priority={2}>!!</b> Medium</>], [3, <><b className="priority" data-priority={3}>!!!</b> High</>]]} />
      {t.isProject ? (
        <>
          <Choice label="Kind" value={t.persistent ? 1 : 0} onPick={v => change({ persistent: !!v, ...(v && { day: null, doneDay: null }) })} options={[[0, 'Ends when it is done'], [1, 'Stays, like a shopping list']]} />
          {!t.persistent && <div className="row"><span className="row-name">Deadline</span><DayPicker label="Deadline" value={t.day} none="None" onPick={day => change({ day })} />{t.day && <button className="quiet" onClick={() => change({ day: null })}>Remove</button>}</div>}
        </>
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
      <div className="row">
        {!t.isProject && <Pick label="Project" none="No project" value={t.projectId} options={data.tasks.filter(p => p.isProject && !p.doneDay).map(p => ({ id: p.id, name: p.title || 'Untitled' }))} onPick={projectId => change({ projectId, ...(projectId && readLink(null)) })} />}
        {!t.projectId && linkOptions(data, linkId(t) ?? '').length > 0 && <Pick label="Vision or goal" none="No vision or goal" value={linkId(t)} options={linkOptions(data, linkId(t) ?? '')} onPick={v => change(readLink(v))} />}
        {!linked && <AreaPick value={t.areaId} onPick={areaId => change({ areaId })} />}
      </div>
      {linked && <LookFields look={t} onChange={change} />}
      {!t.projectId && (
        <form onSubmit={submitStep}>
          <input className="text" aria-label="Add a step" placeholder={t.isProject ? 'Add another step' : 'Add a step to make it a project'} value={step} maxLength={200} onChange={e => setStep(e.target.value)} />
        </form>
      )}
      <div className="row ends">
        <button className="danger" onClick={() => { removeTask(t); onClose() }}>Delete</button>
        {t.isProject && <button className="quiet" onClick={() => { onClose(); go('projects') }}>{count(steps.length, 'step')} in Projects</button>}
      </div>
    </Pop>
  )
}
