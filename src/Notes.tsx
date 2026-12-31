import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { addNote, deleteNote, discardNote, pinNote, writeNote } from './db'
import { dayKey, nameDay, type Note } from './logic'
import { useApp } from './app-context'
import { NOTE_KINDS, setPrefs, usePrefs, type NoteKind } from './prefs'
import { Check } from './ui'

const KINDS: Record<NoteKind, string> = { tasks: 'Tasks’ notes', projects: 'Projects’ notes', goals: 'Goals’ notes', habits: 'Habits’ notes' }
/** What a note belongs to, or null when that is gone. */
function useOwner() {
  const { data } = useApp()
  return ({ link }: Note): { kind: NoteKind; name: string } | null => {
    if (!link || link.table === 'visions') return null
    if (link.table === 'tasks') { const t = data.tasks.find(x => x.id === link.id); return t ? { kind: t.isProject ? 'projects' : 'tasks', name: t.title || 'Untitled' } : null }
    const x = data[link.table].find(y => y.id === link.id)
    return x ? { kind: link.table, name: `${x.icon} ${x.name}`.trim() } : null
  }
}
const lines = (text: string) => { const l = text.split('\n').map(x => x.trim()).filter(Boolean); return { title: l[0] ?? 'New note', more: l.slice(1).join(' ') } }

/** Its first line is the title, which has a field of its own. A line break moves on to the text, like in one piece of writing. */
function Writing({ text, onChange, onBlur }: { text: string; onChange: (text: string) => void; onBlur: () => void }) {
  const at = text.indexOf('\n'), title = at < 0 ? text : text.slice(0, at), body = at < 0 ? '' : text.slice(at + 1)
  const top = useRef<HTMLTextAreaElement>(null), below = useRef<HTMLTextAreaElement>(null), go = useRef<{ to: 'top' | 'below'; caret: number } | null>(null)
  useLayoutEffect(() => {
    if (!go.current) return
    const field = (go.current.to === 'top' ? top : below).current!
    field.focus()
    field.setSelectionRange(go.current.caret, go.current.caret)
    go.current = null
  })
  const typeTitle = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const { value, selectionStart } = e.target, end = value.indexOf('\n')
    if (end >= 0) go.current = { to: 'below', caret: Math.max(0, selectionStart - end - 1) }
    onChange(at < 0 ? value : `${value}\n${body}`)
  }
  // Going back over the line break joins the first line of the text to the title.
  const joinUp = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart, selectionEnd } = e.currentTarget
    if (selectionStart || selectionEnd) return
    if (e.key === 'Backspace') { e.preventDefault(); go.current = { to: 'top', caret: title.length }; onChange(title + body) }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); top.current!.focus(); top.current!.setSelectionRange(title.length, title.length) }
  }
  const stepDown = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'ArrowDown' && e.currentTarget.selectionStart === title.length) { e.preventDefault(); below.current!.focus(); below.current!.setSelectionRange(0, 0) } }
  return (
    <>
      <textarea ref={top} className="note-title" rows={1} aria-label="Title" autoFocus={!text} placeholder="Title" value={title} onChange={typeTitle} onKeyDown={stepDown} onBlur={onBlur} />
      <textarea ref={below} className="note-body" aria-label="Note" placeholder="Write anything" value={body} onChange={e => onChange(`${title}\n${e.target.value}`)} onKeyDown={joinUp} onBlur={onBlur} />
    </>
  )
}
/** One note. It saves itself while you type. */
function Editor({ note: n, owner, onClose, onDelete }: { note: Note; owner: string | null; onClose: () => void; onDelete: () => void }) {
  const { view } = useApp(), [text, setText] = useState(n.text), waiting = useRef<number | undefined>(undefined), now = useRef(n.text), saved = useRef(n.text), gone = useRef(false)
  const flush = () => { clearTimeout(waiting.current); if (!gone.current && now.current !== saved.current) { const before = saved.current, text = (saved.current = now.current); void writeNote(n.id, text).catch(e => { if (saved.current === text) saved.current = before; throw e }) } }
  useEffect(() => {
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
      flush()
      // Left without a word in it: no note.
      if (!gone.current && !now.current.trim()) void (n.link ? deleteNote(n.id) : discardNote(n.id))
    }
  }, [])
  return (
    <section className="note-editor">
      <div className="note-tools">
        <button className="quiet only-small" onClick={onClose}>‹ All notes</button>
        {owner && n.link && <button className="tag" onClick={() => view(n.link!.table, n.link!.id)}>{owner}</button>}
        <span />
        <button className="quiet" aria-pressed={n.pinned} onClick={() => void pinNote(n)}>{n.pinned ? '📌 Pinned' : 'Pin to top'}</button>
        <button className="quiet" onClick={() => { flush(); gone.current = true; onDelete() }}>Delete</button>
      </div>
      <Writing text={text} onBlur={flush} onChange={v => { setText(v); now.current = v; clearTimeout(waiting.current); waiting.current = window.setTimeout(flush, 350) }} />
    </section>
  )
}

export function Notes() {
  const { data, today, notify } = useApp(), { notes: shown } = usePrefs(), ownerOf = useOwner()
  const [open, setOpen] = useState<string | null>(null), [search, setSearch] = useState('')
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const mine = data.notes.filter(n => { if (!n.link) return true; const o = ownerOf(n); return !!o && shown.includes(o.kind) && (n.id === open || !!n.text.trim()) })
  const list = mine.filter(n => { const all = `${n.text} ${ownerOf(n)?.name ?? ''}`.toLowerCase(); return words.every(w => all.includes(w)) }), note = mine.find(n => n.id === open)
  const add = () => { setSearch(''); setOpen(addNote()) }
  const remove = (n: Note) => {
    setOpen(null)
    if (!n.text.trim()) return void discardNote(n.id)
    void deleteNote(n.id)
    notify({ text: `Deleted “${lines(n.text).title}”`, undo: () => void deleteNote(n.id, false) })
  }
  return (
    <div className="notes" data-open={!!note}>
      <div className="page-head"><h1>Notes</h1><button className="primary" onClick={add}>New note</button></div>
      <div className="notes-body">
        <aside>
          <input className="text" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search notes" />
          <div className="notes-show"><span className="hint">Also show</span>{NOTE_KINDS.map(k => <Check key={k} on={shown.includes(k)} onChange={on => setPrefs({ notes: on ? [...shown, k] : shown.filter(x => x !== k) })}>{KINDS[k]}</Check>)}</div>
          <ul className="note-list">
            {list.map(n => { const { title, more } = lines(n.text), owner = ownerOf(n); return (
              <li key={n.id}><button aria-current={n.id === open || undefined} onClick={() => setOpen(n.id)}><strong>{title}</strong>{more && <span>{more}</span>}<small>{[nameDay(dayKey(new Date(n.editedAt)), today), owner && `on ${owner.name}`].filter(Boolean).join(', ')}</small></button>
                <button className="note-pin" aria-pressed={n.pinned} aria-label={`Pin ${title}`} title={n.pinned ? 'Unpin' : 'Pin to top'} onClick={() => void pinNote(n)}>📌</button></li>
            ) })}
          </ul>
          {!list.length && <p className="hint">{words.length ? 'No note has these words.' : 'No notes yet. Write down anything you want to keep.'}</p>}
        </aside>
        {note ? <Editor key={note.id} note={note} owner={ownerOf(note)?.name ?? null} onClose={() => setOpen(null)} onDelete={() => remove(note)} />
          : <section className="note-editor empty"><p className="hint">Choose a note, or start a new one.</p></section>}
      </div>
    </div>
  )
}
