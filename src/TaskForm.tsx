import { useRef, useState, type FormEvent } from 'react'
import { addTask, attachNote, saveSteps } from './db'
import { addDays, clock, parseTime, placed, weekOf, type Task } from './logic'
import { useApp, type Preset } from './app-context'
import { EmojiPicker } from './EmojiPicker'
import { LookFields } from './LookFields'
import { useExample } from './examples'
import { ItemNotes, NoteField } from './NotePop'
import { NOTHING, PendingFields, type Waits } from './Pending'
import { Choice, DayPicker, LineField, linkId, linkOptions, Modal, Pick, readLink, useSave } from './ui'

const LENGTHS = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours'], [180, '3 hours'], [240, '4 hours']] as const
interface Step { id: string | null; title: string }

/** One field per step, and always an empty one to go on with. */
function Steps({ value, onChange, list }: { value: Step[]; onChange: (s: Step[]) => void; list: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div className="steps-field" ref={box}>
      {[...value, { id: null, title: '' }].map((s, i) => (
        <div className="row" key={i}>
          <LineField aria-label={`Step ${i + 1}`} placeholder={i < value.length ? '' : list ? 'Add to the list' : i ? 'Next step' : 'First step'} value={s.title} maxLength={200}
            onChange={e => onChange(i < value.length ? value.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) : [...value, { id: null, title: e.target.value }])}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); box.current!.querySelectorAll('input')[i + 1]?.focus() } }} />
          {i < value.length && <button type="button" className="quiet danger-quiet" aria-label={`Remove step ${i + 1}`} onClick={() => onChange(value.filter((_, k) => k !== i))}>✕</button>}
        </div>
      ))}
    </div>
  )
}

/** Creates or changes a task or a project. */
export function TaskForm({ task: t, project = false, preset = {} }: { task: Task | null; project?: boolean; preset?: Preset }) {
  const { data, today, back, changeTask, removeTask, pend } = useApp(), isProject = t?.isProject ?? project
  const late = !!t && !isProject && placed(t, today).late, had = t && !late ? t.start : null, old = data.tasks.filter(x => t && x.projectId === t.id)
  const [f, set] = useState({
    title: t?.title ?? preset.name ?? '', icon: t?.icon ?? '', color: t?.color ?? '', areaId: t?.areaId ?? null, override: t?.override ?? false, projectId: t?.projectId ?? preset.projectId ?? null, visionId: t?.visionId ?? preset.visionId ?? null, goalId: t?.goalId ?? preset.goalId ?? null,
    priority: t?.priority ?? (0 as Task['priority']), day: t?.day ?? preset.day ?? null, span: t?.span ?? ('day' as Task['span']), time: had !== null ? clock(had) : preset.start !== undefined ? clock(preset.start) : '', minutes: t?.minutes ?? 60, persistent: t?.persistent ?? false,
    steps: old.map((s): Step => ({ id: s.id, title: s.title })), note: '', waits: (t?.pending ? { text: t.pending.text, link: t.pending.link, remind: t.pending.remind } : null) as Waits | null,
  })
  const put = (c: Partial<typeof f>) => set(x => ({ ...x, ...c })), kind = f.persistent ? 'list' : isProject ? 'project' : 'task', example = useExample(`${kind}s`)
  const start = f.day && f.span === 'day' && !isProject ? parseTime(f.time) : null, problem = f.time.trim() && f.day && f.span === 'day' && start === null ? 'Write the time like 14:30.' : ''
  const week = weekOf(today), when = [['Today', today, 'day'], ['Tomorrow', addDays(today, 1), 'day'], ['This week', week, 'week'], ['Next week', addDays(week, 7), 'week'], ['No day', null, 'day']] as const
  const now = when.findIndex(([, d, s]) => (f.span === 'week' && f.day ? s === 'week' && d === weekOf(f.day) : s === 'day' && d === f.day)), links = linkOptions(data, linkId(f) ?? '')
  const saving = useSave(back), [was] = useState(() => JSON.stringify(f.waits))
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!f.title.trim() || problem) return
    const { steps, note: text, time: _, waits, ...rest } = f, all: Partial<Task> & { title: string } = { ...rest, title: f.title.trim(), isProject, start: isProject ? null : start, day: f.persistent ? null : f.day }
    saving(async () => {
      const id = t ? t.id : await addTask({ ...all, ...(waits && !f.persistent && { pending: { ...waits, since: today } }) })
      if (t) await keepChanges(t, all)
      if (t && !t.doneDay && JSON.stringify(waits) !== was) await pend(t, f.persistent ? null : waits)
      if (isProject) await saveSteps(id, old, steps)
      await attachNote({ table: 'tasks', id }, text)
      preset.then?.({ table: 'tasks', id })
    })
  }
  const keepChanges = async (t: Task, all: Partial<Task>) => {
    // Only what was changed, so that an overdue task isn't planned again by renaming it.
    const change = Object.fromEntries(Object.entries(all).filter(([k, v]) => (k === 'start' ? v !== had : v !== t[k as keyof Task]))) as Partial<Task>
    if (late && 'start' in change && !('day' in change)) change.day = today
    if (Object.keys(change).length) await changeTask(t, change)
  }
  return (
    <Modal value={f} name={f.title.trim() || `this ${kind}`} onClose={back} className="form-window">
      {() => (
        <form onSubmit={save}>
          <h2>{t ? 'Edit' : 'New'} {kind}</h2>
          <div className="name-row">
            {isProject && <EmojiPicker value={f.icon} onPick={icon => put({ icon })} label="Emoji" optional />}
            <label className="field">{isProject ? 'Name' : 'What needs doing?'}<LineField autoFocus={!t} required value={f.title} maxLength={200} placeholder={example} onChange={e => put({ title: e.target.value })} /></label>
          </div>
          {isProject && <Choice label="Kind" value={f.persistent ? 1 : 0} onPick={v => put({ persistent: !!v })} options={[[0, 'Project'], [1, 'Persistent list']]} />}
          {f.persistent ? <p className="hint">A persistent list, such as shopping, is never finished.</p> : isProject ? (
            <div className="row"><span className="row-name">Deadline</span><DayPicker label="Deadline" value={f.day} none="None" onPick={day => put({ day })} />{f.day && <button type="button" className="quiet" onClick={() => put({ day: null })}>Remove</button>}</div>
          ) : (
            <fieldset>
              <legend>When</legend>
              <Choice label="When" value={now} onPick={i => put({ day: when[i][1], span: when[i][2] })} options={when.map(([text], i) => [i, text] as const)} />
              <div className="row sub">
                <DayPicker label="Another day" value={now < 0 ? f.day : null} none="Another day" onPick={day => put({ day, span: 'day' })} />
                {f.day && f.span === 'day' && <input className="text time" aria-label="Time" placeholder="Any time" value={f.time} onChange={e => put({ time: e.target.value })} />}
                {start !== null && <Pick label="Length" action value={String(f.minutes)} none={`${f.minutes} min`} options={LENGTHS.map(([m, text]) => ({ id: String(m), name: text }))} onPick={m => m && put({ minutes: Number(m) })} />}
              </div>
            </fieldset>
          )}
          <fieldset><legend>Priority</legend><Choice label="Priority" value={f.priority} onPick={priority => put({ priority })}
            options={[[0, 'None'], [1, <><b className="priority" data-priority={1}>!</b> Low</>], [2, <><b className="priority" data-priority={2}>!!</b> Medium</>], [3, <><b className="priority" data-priority={3}>!!!</b> High</>]]} /></fieldset>
          {!f.persistent && !t?.doneDay && <fieldset><legend>Status</legend><Choice label="Status" value={f.waits ? 1 : 0} onPick={v => put({ waits: v ? NOTHING : null })} options={[[0, 'Active'], [1, '⏳ Pending']]} />{f.waits && <div className="sub"><PendingFields value={f.waits} self={t} onChange={waits => put({ waits })} /></div>}</fieldset>}
          {isProject && <fieldset><legend>{f.persistent ? 'On the list' : 'Steps'}</legend><Steps value={f.steps} onChange={steps => put({ steps })} list={f.persistent} /></fieldset>}
          <fieldset>
            <legend>Belongs to</legend>
            <div className="row">
              {!isProject && <Pick label="Project" none="No project" value={f.projectId} options={data.tasks.filter(p => p.isProject && (!p.doneDay || p.id === f.projectId)).map(p => ({ id: p.id, name: p.title || 'Untitled', icon: p.icon }))} onPick={projectId => put({ projectId, ...(projectId && readLink(null)) })} />}
              {!f.projectId && links.length > 0 && <Pick label="Vision or goal" none="No vision or goal" value={linkId(f)} options={links} onPick={id => put(readLink(id))} />}
            </div>
            <div className="sub"><LookFields look={f} onChange={put} /></div>
          </fieldset>
          {t ? <ItemNotes link={{ table: 'tasks', id: t.id }} name={f.title.trim() || `this ${kind}`} /> : <NoteField name={f.title.trim() || `this ${kind}`} value={f.note} onChange={text => put({ note: text })} />}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {t && <button type="button" className="danger" onClick={() => removeTask(t)}>Delete {kind}</button>}
            <button type="button" className="quiet" onClick={back}>Cancel</button><button className="primary" disabled={!!problem}>{t ? 'Save changes' : `Add ${kind}`}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
