import { useEffect, useRef } from 'react'
import { openUnder } from './logic'
import { useApp, type Kind, type Preset, type Sure, type Table } from './app-context'
import { ClockWindow, type ClockWin } from './ClockWindows'
import { FurtherForm, GoalForm } from './GoalForm'
import { HabitForm } from './HabitForm'
import { JournalWindow, type JournalWin } from './JournalWindows'
import { TaskForm } from './TaskForm'
import { ViewWindow } from './View'
import { VisionForm } from './Vision'

export type Win = { mode: 'view'; table: Table; id: string; moving: boolean } | { mode: 'edit' | 'further'; table: Table; id: string } | { mode: 'new'; kind: Kind; preset: Preset } | { mode: 'journal'; w: JournalWin } | { mode: 'clock'; w: ClockWin }

/** The window on top of the page. Going from one item to a linked one keeps the way back. */
export function Windows({ stack, close }: { stack: Win[]; close: () => void }) {
  const { data } = useApp(), w = stack.at(-1)
  if (!w) return null
  if (w.mode === 'journal') return <JournalWindow key={`${stack.length}${JSON.stringify(w.w)}`} w={w.w} />
  if (w.mode === 'clock') return <ClockWindow key={`${stack.length}${JSON.stringify(w.w)}`} w={w.w} />
  const key = `${stack.length}${w.mode}${'id' in w ? w.id : w.kind}${w.mode === 'view' && w.moving}`
  if (w.mode === 'view') return <ViewWindow key={key} table={w.table} id={w.id} moving={w.moving} deeper={stack.length > 1} close={close} />
  const id = w.mode === 'new' ? null : w.id, preset = w.mode === 'new' ? w.preset : {}, kind: Kind = w.mode === 'new' ? w.kind : w.table, find = <T extends { id: string }>(l: T[]) => l.find(x => x.id === id) ?? null
  if (w.mode === 'further') { const g = find(data.goals); return g && <FurtherForm key={key} goal={g} /> }
  if (kind === 'visions') return <VisionForm key={key} vision={find(data.visions)} statement={id === 'me'} />
  if (kind === 'goals') return <GoalForm key={key} goal={find(data.goals)} preset={preset} />
  if (kind === 'habits') return <HabitForm key={key} habit={find(data.habits)} preset={preset} />
  return <TaskForm key={key} task={find(data.tasks)} project={kind === 'projects'} preset={preset} />
}

/** Asks before completing something that open items still serve. */
export function Guard({ table, id, onReview, onAnyway, onClose }: { table: 'goals' | 'visions'; id: string; onReview: () => void; onAnyway: () => void; onClose: () => void }) {
  const { data } = useApp(), ref = useRef<HTMLDialogElement>(null), u = openUnder(data, table === 'goals' ? { goalId: id } : { visionId: id }), n = u.goals.length + u.habits.length + u.tasks.length
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="ask guard" aria-label="Before you complete it" onCancel={e => { e.preventDefault(); onClose() }}>
      <h2>{n === 1 ? 'One open item still serves' : `${n} open items still serve`} this {table === 'goals' ? 'goal' : 'vision'}</h2>
      <p>If you complete it now, {n === 1 ? 'it' : 'they'} will be unlinked. We recommend moving {n === 1 ? 'it' : 'them'} first.</p>
      <div className="dialog-actions"><button className="quiet" onClick={onAnyway}>Complete anyway</button><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" autoFocus onClick={onReview}>Review {n === 1 ? 'it' : 'them'}</button></div>
    </dialog>
  )
}

/** Asks before something is gone for good, or before something that needs a choice. */
export function SureAsk({ ask: a, onClose }: { ask: Sure; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="ask sure" aria-label={a.title} onCancel={e => { e.preventDefault(); onClose() }}>
      <h2>{a.title}</h2>
      <p>{a.text}</p>
      {a.lines && <ul className="ask-lines">{a.lines.map(l => <li key={l}>{l}</li>)}</ul>}
      {a.only ? <div className="dialog-actions"><button className="primary" autoFocus onClick={onClose}>{a.yes}</button></div>
        : a.other ? <div className="ask-three"><button className={a.calm ? 'primary' : 'destroy'} onClick={() => { onClose(); a.run() }}>{a.yes}</button><button className={`secondary ${a.calm ? '' : 'danger-quiet'}`} onClick={() => { onClose(); a.other!.run() }}>{a.other.text}</button><button className="secondary" autoFocus onClick={onClose}>Cancel</button></div>
          : <div className="dialog-actions"><button className="secondary" autoFocus onClick={onClose}>Cancel</button><button className={a.calm ? 'primary' : 'destroy'} onClick={() => { onClose(); a.run() }}>{a.yes}</button></div>}
    </dialog>
  )
}
