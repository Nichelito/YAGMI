import { useState } from 'react'
import { attachNote } from './db'
import type { NoteLink } from './logic'
import { useApp } from './app-context'
import { Modal, useSave } from './ui'

/** Nothing but the text, Cancel and Save. */
export function NotePop({ name, value, onSave, onClose }: { name: string; value: string; onSave: (text: string) => unknown; onClose: () => void }) {
  const [text, setText] = useState(value)
  const saving = useSave(onClose), save = () => saving(async () => onSave(text))
  return (
    <Modal value={text} name={`the note on ${name}`} onClose={onClose} className="note-window">
      {() => (
        <>
          <textarea className="text" autoFocus rows={10} aria-label={`Note on ${name}`} placeholder="Write anything" value={text} onChange={e => setText(e.target.value)} onFocus={e => e.target.setSelectionRange(text.length, text.length)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save() } }} />
          <div className="dialog-actions"><button type="button" className="quiet" onClick={onClose}>Cancel</button><button type="button" className="primary" onClick={save}>Save</button></div>
        </>
      )}
    </Modal>
  )
}
/** The note inside a form. It is saved together with the rest. */
export function NoteField({ name, value, onChange }: { name: string; value: string; onChange: (text: string) => unknown }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="note-block">
      {value.trim() ? <button type="button" className="note-text" title="Edit the note" onClick={() => setOpen(true)}>{value}</button> : <button type="button" className="quiet add" onClick={() => setOpen(true)}>+ Add a note</button>}
      {open && <NotePop name={name} value={value} onSave={onChange} onClose={() => setOpen(false)} />}
    </div>
  )
}
export const useNote = (id: string | undefined) => useApp().data.notes.find(n => n.link && n.link.id === id && n.text.trim())?.text ?? ''
/** The note of an item, where the item is shown. */
export const ItemNote = ({ link, name }: { link: NoteLink; name: string }) => <NoteField name={name} value={useNote(link.id)} onChange={text => attachNote(link, text)} />
