import { Suspense, useEffect, useRef, useState } from 'react'
import { addNote, archiveNote, discardNote, eraseNotes, pinNote, TRASH_DAYS, trashNote, writeNote } from './db'
import { dayKey, daysBetween, nameDay, NOTE_KINDS, noteLines, ownerOf, placeOf, plainText, type Note, type NoteKind, type NotePlace, type Owner } from './logic'
import { useApp } from './app-context'
import { Writing } from './NotePop'
import { setPrefs, usePrefs } from './prefs'
import { usePress } from './press'
import { Check, Choice, count, PopButton } from './ui'

const KINDS: Record<NoteKind, string> = { own: 'Standalone', tasks: 'On tasks', projects: 'On projects', goals: 'On goals', habits: 'On habits', visions: 'On visions' }
const PLACES: readonly (readonly [NotePlace, string])[] = [['notes', 'Notes'], ['archive', 'Archive'], ['trash', 'Trash']]
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>

function OwnerLine({ owner: o }: { owner: Owner }) {
  const { view, edit } = useApp(), press = usePress(() => view(o.link.table, o.link.id), () => edit(o.link.table, o.link.id))
  return <p className="note-owner"><span>Linked to {o.what}</span>{o.gone ? <b>{o.icon} {o.name}</b> : <button className="tag" {...press}>{o.icon} {o.name}</button>}</p>
}
const SCREENFUL = 100

/** One note. It saves itself while you type. */
function Editor({ note: n, owner, place, onClose, onLeave }: { note: Note; owner: Owner | null; place: NotePlace; onClose: () => void; onLeave: (did: string, undo: () => void, work: () => Promise<unknown>) => void }) {
  const { sure } = useApp(), { noteList } = usePrefs(), waiting = useRef<number | undefined>(undefined), now = useRef(n.text), saved = useRef(n.text), gone = useRef(false)
  const flush = () => { clearTimeout(waiting.current); if (!gone.current && now.current !== saved.current) { const before = saved.current, text = (saved.current = now.current); void writeNote(n.id, text).catch(e => { if (saved.current === text) saved.current = before; throw e }) } }
  useEffect(() => {
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
      flush()
      // Left without a word in it: no note.
      if (!gone.current && !now.current.trim()) void (n.link || n.text.trim() ? eraseNotes([n]) : discardNote(n.id))
    }
  }, [])
  const leave = (did: string, undo: () => void, work: () => Promise<unknown>) => { flush(); if (!now.current.trim()) return onClose(); gone.current = true; onLeave(did, undo, work) }
  const erase = () => sure({ title: 'Delete this note for good?', text: `“${noteLines(n.text).title}” will be gone. There is no way to get it back.`, yes: 'Delete for good', run: () => leave('', () => {}, () => eraseNotes([n])) })
  return (
    <section className="note-editor">
      <div className="note-tools">
        <button className="quiet only-small" onClick={onClose}>‹ Notes</button>
        <button className="note-tool not-small" aria-pressed={!noteList} aria-label={noteList ? 'Hide the list' : 'Show the list'} title={noteList ? 'Hide the list, for more room to write' : 'Show the list'} onClick={() => setPrefs({ noteList: !noteList })}><Icon d={noteList ? 'M4 5h16v14H4zM9.5 5v14M17 9.5 14.5 12l2.5 2.5' : 'M4 5h16v14H4zM9.5 5v14M14 9.5l2.5 2.5-2.5 2.5'} /></button>
        <span />
        {place === 'trash' ? <><button className="quiet" onClick={() => leave('Restored', () => void trashNote(n.id), () => trashNote(n.id, false))}>Restore</button><button className="quiet danger-quiet" onClick={erase}>Delete for good</button></> : (
          <>
            <button className="quiet" aria-pressed={n.pinned} onClick={() => void pinNote(n)}>{n.pinned ? '📌 Pinned' : 'Pin'}</button>
            {place === 'archive' ? <button className="quiet" onClick={() => leave('Put back', () => void archiveNote(n.id, true), () => archiveNote(n.id, false))}>Put back</button> : <button className="quiet" onClick={() => leave('Archived', () => void archiveNote(n.id, false), () => archiveNote(n.id, true))}>Archive</button>}
            <button className="quiet danger-quiet" onClick={() => leave('Moved to the trash:', () => void trashNote(n.id, false), () => trashNote(n.id))}>Delete</button>
          </>
        )}
      </div>
      {owner && <OwnerLine owner={owner} />}
      <Suspense fallback={<div className="writing" />}><Writing text={n.text} readOnly={place === 'trash'} onBlur={flush} onChange={v => { now.current = v; clearTimeout(waiting.current); waiting.current = window.setTimeout(flush, 350) }} /></Suspense>
    </section>
  )
}

export function Notes() {
  const { data, today, notify, sure } = useApp(), { notes: shown, noteList } = usePrefs()
  const [open, setOpen] = useState<string | null>(null), [search, setSearch] = useState(''), [place, setPlace] = useState<NotePlace>('notes'), [most, setMost] = useState(SCREENFUL)
  useEffect(() => setMost(SCREENFUL), [search, place, shown])
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const all = data.notes.map(n => { const owner = ownerOf(data, n.link); return { n, owner, place: placeOf(n, owner) } }).filter(x => x.n.id === open || x.n.text.trim() || !x.n.link)
  // The archive and the trash are for finding something back, so they show everything.
  const here = all.filter(x => x.place === place && (place !== 'notes' || shown.includes(x.owner?.kind ?? 'own')))
  const list = !words.length ? here : here.filter(({ n, owner }) => { const text = `${plainText(n.text)} ${owner?.name ?? ''}`.toLowerCase(); return words.every(w => text.includes(w)) }), now = all.find(x => x.n.id === open && x.place === place)
  const add = () => { setSearch(''); setPlace('notes'); if (!shown.includes('own')) setPrefs({ notes: ['own', ...shown] }); setOpen(addNote()) }
  const go = (p: NotePlace) => { setOpen(null); setPlace(p) }
  const narrowed = shown.length !== 1 || shown[0] !== 'own'
  return (
    <div className="notes" data-open={!!now} data-wide={!noteList && !!now}>
      <div className="page-head"><h1>Notes</h1><button className="primary" onClick={add}>New note</button></div>
      <div className="notes-body">
        <aside>
          <div className="note-search">
            <label className="search"><Icon d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 20 20" /><input className="text" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search notes" /></label>
            {place === 'notes' && <PopButton label="Filter" className={`note-tool ${narrowed ? 'on' : ''}`} panel="editor-pop note-filter" button={<Icon d="M4 5.5h16l-6.2 7.2v5.1l-3.6 1.7v-6.8z" />}>{() => <div className="notes-show">{NOTE_KINDS.map(k => <Check key={k} on={shown.includes(k)} onChange={on => setPrefs({ notes: NOTE_KINDS.filter(x => (x === k ? on : shown.includes(x))) })}>{KINDS[k]}</Check>)}</div>}</PopButton>}
          </div>
          <div className="places"><Choice label="Where to look" value={place} options={PLACES} onPick={go} />
            {place === 'trash' && <p className="hint">Notes stay here for {TRASH_DAYS} days.</p>}{place === 'trash' && here.length > 0 && <button className="quiet danger-quiet" onClick={() => sure({ title: 'Empty the trash?', text: `${count(here.length, 'note')} will be deleted for good. There is no way to get ${here.length === 1 ? 'it' : 'them'} back.`, yes: 'Delete for good', run: () => { setOpen(null); void eraseNotes(here.map(x => x.n)); notify({ text: `${count(here.length, 'note')} deleted for good` }) } })}>Empty the trash</button>}</div>
          <ul className="note-list">
            {list.slice(0, most).map(({ n, owner }) => { const { title, more } = noteLines(n.text), left = n.trashed === null ? 0 : Math.max(1, TRASH_DAYS - daysBetween(dayKey(new Date(n.trashed)), today)); return (
              <li key={n.id}><button aria-current={n.id === open || undefined} onClick={() => setOpen(n.id)}><strong>{title}</strong>{more && <span>{more}</span>}<small>{[n.trashed === null ? nameDay(dayKey(new Date(n.editedAt)), today) : `${count(left, 'day')} left`, owner && `${owner.icon} ${owner.name}`.trim()].filter(Boolean).join(' · ')}</small></button>
                {place !== 'trash' && <button className="note-pin" aria-pressed={n.pinned} aria-label={`Pin ${title}`} title={n.pinned ? 'Unpin' : 'Pin to top'} onClick={() => void pinNote(n)}>📌</button>}</li>
            ) })}
            {list.length > most && <li><button className="quiet" onClick={() => setMost(most + 200)}>Show more</button></li>}
          </ul>
          {!list.length && <p className="hint">{words.length ? 'No note has these words.' : place === 'archive' ? 'Nothing archived. Notes come here by themselves when what they belong to is done.' : place === 'trash' ? 'The trash is empty.' : shown.length ? 'No notes yet. Write down anything you want to keep.' : 'The filter hides everything.'}</p>}
        </aside>
        {now ? <Editor key={now.n.id} note={now.n} owner={now.owner} place={place} onClose={() => setOpen(null)} onLeave={(did, undo, work) => { const { title } = noteLines(now.n.text); setOpen(null); void work(); notify(did ? { text: `${did} “${title}”`, undo } : { text: `“${title}” is gone for good` }) }} />
          : <section className="note-editor empty"><p className="hint">{place === 'notes' ? 'Choose a note, or start a new one.' : 'Choose a note.'}</p></section>}
      </div>
    </div>
  )
}
