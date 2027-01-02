import { useEffect, useRef, useState } from 'react'
import { blockerOf, circular, nameDay, resting, shortDate, waitingFor, withId, type NoteLink, type Pending, type Task } from './logic'
import { useApp } from './app-context'
import { LinkPick } from './LinkPick'
import { DayPicker, LineField, PopButton } from './ui'

export type Waits = Omit<Pending, 'since'>
export const NOTHING: Waits = { text: '', link: null, remind: null }
/** "waiting for the delivery" */
export function useWaiting(t: Task): string {
  const { data } = useApp()
  if (t.doneDay || !resting(data.tasks, t)) return ''
  if (!t.pending) return 'its project is pending'
  const what = waitingFor(data, t.pending)
  return what ? `waiting for ${what}` : 'pending'
}
export const Hourglass = ({ task: t }: { task: Task }) => { const why = useWaiting(t); return why ? <span className="hourglass" role="img" aria-label={`Pending, ${why}`} title={why[0].toUpperCase() + why.slice(1)}>⏳</span> : null }

/** What something waits for, in words or as another item, and when to think of it again. `self` is what waits. */
export function PendingFields({ value: p, self, onChange }: { value: Waits; self: Task | null; onChange: (p: Waits) => void }) {
  const { data } = useApp(), [text, setText] = useState(p.text), b = p.link && blockerOf(data, p.link), last = useRef(p.text)
  useEffect(() => { if (p.text !== last.current) setText(p.text); last.current = p.text }, [p.text])
  // Neither itself, nor a step of itself, nor anything that waits for it.
  const fits = (l: NoteLink) => !self || (!(l.table === 'tasks' && (l.id === self.id || withId(data.tasks, l.id)?.projectId === self.id)) && !(l.table === 'tasks' && l.id === self.projectId) && !circular(data.tasks, self.id, l))
  const put = () => { if (text.trim() !== p.text) { last.current = text.trim(); onChange({ ...p, text: text.trim() }) } }
  return (
    <div className="pending-fields">
      <div><p className="field-name">Waiting for</p>
        {b ? <div className="row"><span className="link-chip"><span>{b.icon} {b.name}</span><button type="button" className="chip-off" aria-label={`Don’t wait for ${b.name}`} title="Remove" onClick={() => onChange({ ...p, link: null })}>✕</button></span><span className="hint">It opens again once that is finished.</span></div>
          : <div className="row pending-what"><LineField aria-label="What it waits for" placeholder="The delivery, an answer… (optional)" value={text} maxLength={100} onChange={e => setText(e.target.value)} onBlur={put} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); put() } }} /><LinkPick label="Wait for another item" button="or an item" closable fits={fits} onPick={link => onChange({ ...p, text: '', link })} /></div>}
      </div>
      <div className="row"><span className="row-name">Remind me</span><DayPicker label="Reminder" value={p.remind} none="No date" onPick={remind => onChange({ ...p, remind })} />{p.remind && <button type="button" className="quiet" onClick={() => onChange({ ...p, remind: null })}>Remove</button>}</div>
    </div>
  )
}
function Panel({ task: t, close }: { task: Task; close: () => void }) {
  const { pend } = useApp()
  // Pressing the sign is all it takes. What it waits for can be added, or not.
  useEffect(() => { if (!t.pending) pend(t, NOTHING) }, [])
  return (
    <>
      <p className="pending-head"><b>⏳ Pending{t.pending ? ` since ${shortDate(t.pending.since, false)}` : ''}</b></p>
      <p className="hint">It rests, and doesn’t count for your day until it is done.</p>
      <PendingFields value={t.pending ?? NOTHING} self={t} onChange={p => pend(t, p)} />
      <div className="dialog-actions"><button type="button" className="quiet" onClick={() => { pend(t, null); close() }}>Not pending</button><button type="button" className="primary" onClick={close}>Done</button></div>
    </>
  )
}
/** The sign that lets something wait. It stays visible while it does. */
export function PendingButton({ task: t, always = false }: { task: Task; always?: boolean }) {
  if (t.doneDay || t.persistent) return null
  const name = t.title || 'Untitled'
  return <span className={t.pending || always ? 'pending-sign' : 'pending-sign hover-sign'}><PopButton label={t.pending ? `${name} is pending. Change it` : `${name} has to wait`} className="sign" panel="pending-pop" apart button={<span aria-hidden="true">⏳</span>}>{close => <Panel task={t} close={close} />}</PopButton></span>
}
export const pendingFact = (p: Pending, today: string) => [`⏳ Pending since ${nameDay(p.since, today)}`, p.remind && `reminder ${nameDay(p.remind, today)}`].filter(Boolean).join(', ')
