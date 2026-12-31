import { useState, type FormEvent } from 'react'
import { useDndContext, useDraggable, useDroppable } from '@dnd-kit/core'
import { addTask } from './db'
import { addDays, frogDone, frogOf, tasksOn } from './logic'
import { useApp } from './app-context'
import { PopButton } from './ui'

function Which({ day, close }: { day: string; close: () => void }) {
  const { data, today, frog } = useApp(), [text, setText] = useState('')
  const now = frogOf(data.tasks, day, today)?.id ?? null, open = tasksOn(data.tasks, day, today).filter(t => !t.doneDay)
  const choose = (id: string | null) => { frog(day, id); close() }
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) void addTask({ title: text.trim(), day }).then(choose) }
  return (
    <>
      <p className="list-group">Which one?</p>
      {open.map(t => <button type="button" key={t.id} aria-pressed={t.id === now} onClick={() => choose(t.id)}>{t.title || 'Untitled'}</button>)}
      <form onSubmit={submit}><input className="text" aria-label="Something else" placeholder="Something else" value={text} maxLength={200} onChange={e => setText(e.target.value)} /></form>
      {now && <button type="button" className="put-back" onClick={() => choose(null)}>None of them</button>}
    </>
  )
}
/** The frog itself: drag it onto a task, or press it to choose from a list. */
export function FrogButton({ day }: { day: string }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `frog:${day}`, data: { frog: day } })
  return (
    <span ref={setNodeRef} {...listeners} className="frog" data-dragging={isDragging}>
      <PopButton label="Choose the one thing: drag me onto a task, or press" panel="list frog-pop" button="🐸">{close => <Which day={day} close={close} />}</PopButton>
    </span>
  )
}
/** Asks for the one thing of a day. Once it is chosen the question is gone, until the frog is lifted again. */
export function FrogAsk({ day, short = false }: { day: string; short?: boolean }) {
  const { data, today } = useApp(), lifted = useDndContext().active?.id === `frog:${day}`, chosen = frogOf(data.tasks, day, today)
  const { setNodeRef, isOver } = useDroppable({ id: `back:${day}`, disabled: !chosen })
  if (day < today || (chosen && !lifted)) return null
  if (chosen) return <p ref={setNodeRef} className="frog-ask back" data-frog-place={day} data-over={isOver}>{short ? 'Back here' : 'Drop it here to choose none'}</p>
  const again = data.tasks.some(t => frogDone(t, day)), when = day === today ? ' today' : day === addDays(today, 1) ? ' tomorrow' : ' that day'
  return <p className="frog-ask"><span>{again ? (short ? 'Another?' : `Another frog for${when}?`) : short ? 'The one thing?' : `What’s the one thing${when}?`}</span><FrogButton day={day} /></p>
}
