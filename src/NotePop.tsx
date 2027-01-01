import { lazy, Suspense, useState } from 'react'
import { attachNote, trashNote } from './db'
import { dayKey, nameDay, noteLines, type Note, type NoteLink } from './logic'
import { useApp } from './app-context'
import { Modal, useSave } from './ui'

// The editor is a big part of the app, so it is only loaded where something is written.
export const Writing = lazy(() => import('./Writing'))

/** A note on something, with Cancel and Save. */
export function NotePop({ name, value, onSave, onClose, onDelete }: { name: string; value: string; onSave: (text: string) => unknown; onClose: () => void; onDelete?: () => void }) {
  const [text, setText] = useState(value)
  const saving = useSave(onClose), save = () => saving(async () => onSave(text))
  return (
    <Modal value={text} name={`the note on ${name}`} onClose={onClose} className="note-window">
      {() => (
        <>
          <Suspense fallback={<div className="writing" />}><Writing text={value} onChange={setText} onSave={save} focus={value ? 'text' : 'title'} /></Suspense>
          <div className="dialog-actions">{onDelete && <button type="button" className="danger" onClick={onDelete}>Delete note</button>}<button type="button" className="secondary" onClick={onClose}>Cancel</button><button type="button" className="primary" onClick={save}>Save</button></div>
        </>
      )}
    </Modal>
  )
}
const Card = ({ text, when, onOpen }: { text: string; when?: string; onOpen: () => void }) => {
  const { title, more } = noteLines(text)
  return <button type="button" className="note-card" title="Edit the note" onClick={onOpen}><strong>{title}</strong>{more && <span>{more}</span>}{when && <small>{when}</small>}</button>
}
/** The first note of something that is still being made. It is saved together with the rest. */
export function NoteField({ name, value, onChange }: { name: string; value: string; onChange: (text: string) => unknown }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="note-block">
      {value.trim() ? <Card text={value} onOpen={() => setOpen(true)} /> : <button type="button" className="quiet add" onClick={() => setOpen(true)}>+ Add a note</button>}
      {open && <NotePop name={name} value={value} onSave={onChange} onClose={() => setOpen(false)} />}
    </div>
  )
}
/** All notes of an item, where the item is shown. */
export function ItemNotes({ link, name }: { link: NoteLink; name: string }) {
  const { data, today, notify } = useApp(), [open, setOpen] = useState<Note | 'new' | null>(null), old = open === 'new' ? null : open
  const list = data.notes.filter(n => n.link?.id === link.id && n.trashed === null && n.text.trim()).sort((a, b) => a.createdAt - b.createdAt)
  const remove = (n: Note) => { setOpen(null); void trashNote(n.id); notify({ text: `“${noteLines(n.text).title}” is in the trash`, undo: () => void trashNote(n.id, false) }) }
  return (
    <div className="note-block">
      {list.map(n => <Card key={n.id} text={n.text} when={nameDay(dayKey(new Date(n.editedAt)), today)} onOpen={() => setOpen(n)} />)}
      <button type="button" className="quiet add" onClick={() => setOpen('new')}>{list.length ? '+ Add another note' : '+ Add a note'}</button>
      {open && <NotePop name={name} value={old?.text ?? ''} onSave={text => attachNote(link, text, old?.id)} onClose={() => setOpen(null)} onDelete={old ? () => remove(old) : undefined} />}
    </div>
  )
}
