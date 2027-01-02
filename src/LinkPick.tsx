import { useState } from 'react'
import { addTask } from './db'
import { linkables, lookOf, ownerOf, sameLink, searchLinks, suggestions, withId, type Data, type Linkable, type NoteLink } from './logic'
import { useApp, type Kind } from './app-context'
import { paint } from './colors'
import { arrowKeys, Chevron, LineField, PopButton } from './ui'

const NEW: [Kind, string][] = [['tasks', 'Task'], ['habits', 'Habit'], ['projects', 'Project'], ['goals', 'Goal']]
/**
 * Everything something can be linked to: what was used most, what is most pressing, and a search through all of it. With
 * `closable` only what can be finished.
 */
function Search({ except, closable, fits, onPick }: { except: NoteLink[]; closable: boolean; fits?: (l: NoteLink) => boolean; onPick: (l: NoteLink) => void }) {
  const { data, today, create } = useApp(), [text, setText] = useState(''), typed = text.trim(), ok = (l: NoteLink) => !except.some(x => sameLink(x, l)) && (!fits || fits(l))
  const row = (x: Linkable) => <button type="button" key={`${x.table}:${x.id}`} onClick={() => onPick({ table: x.table, id: x.id })}><span className="link-icon" aria-hidden="true">{x.icon}</span><span className="link-name">{x.name}</span><small>{x.what}</small></button>
  const found = typed ? searchLinks(linkables(data, closable).filter(ok), typed) : [], { used, pressing } = typed ? { used: [], pressing: [] } : suggestions(data, today, closable)
  const list = (name: string, all: Linkable[]) => { const some = all.filter(ok); return some.length > 0 && <><p className="list-group">{name}</p>{some.map(row)}</> }
  return (
    <div onKeyDown={arrowKeys}>
      <LineField data-autofocus aria-label="Search for something to link" placeholder="Search everything" value={text} maxLength={60} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (found[0]) onPick(found[0]) } }} />
      {typed ? (found.length ? found.map(row) : <p className="hint link-none">Nothing open with that name.</p>) : <>{list('Most used', used)}{list(closable ? 'Open' : 'Up next', pressing)}</>}
      {!closable && <><p className="list-group">{typed ? `Create “${typed}”` : 'Create'}</p><div className="row link-new">{NEW.map(([kind, name]) => <button type="button" key={kind} className="quiet" onClick={() => {
        // A task only needs its name. Everything else has a form to fill in.
        if (kind === 'tasks' && typed) void addTask({ title: typed }).then(id => onPick({ table: 'tasks', id }))
        else create(kind, { name: typed, then: onPick })
      }}>+ {name}</button>)}</div></>}
    </div>
  )
}
export function LinkPick({ label, button, className = 'pick', except = [], closable = false, fits, onPick }: { label: string; button?: string; className?: string; except?: NoteLink[]; closable?: boolean; fits?: (l: NoteLink) => boolean; onPick: (l: NoteLink) => void }) {
  return <PopButton label={label} className={className} panel="list link-pop" button={<><span>{button ?? label}</span>{className === 'pick' && <Chevron />}</>}>{close => <Search except={except} closable={closable} fits={fits} onPick={l => { onPick(l); close() }} />}</PopButton>
}
/** The colour of anything that can be linked. */
export function colorOf(data: Data, l: NoteLink): string {
  const x = l.table === 'habits' ? withId(data.habits, l.id) : l.table === 'goals' ? withId(data.goals, l.id) : l.table === 'tasks' ? withId(data.tasks, l.id) : undefined
  return x ? lookOf(data, x).color : l.table === 'visions' ? (withId(data.visions, l.id)?.color ?? '') : ''
}
/** What something is linked to, each with a way to take it off, and a way to add more. */
export function LinkChips({ links, onChange, none = 'Link to…' }: { links: NoteLink[]; onChange: (l: NoteLink[]) => void; none?: string }) {
  const { data, view } = useApp(), all = links.flatMap(l => { const o = ownerOf(data, l); return o && !o.gone ? [{ l, o }] : [] })
  return (
    <div className="link-chips">
      {all.map(({ l, o }) => <span key={`${l.table}:${l.id}`} className="link-chip" style={paint(colorOf(data, l))}><button type="button" onClick={() => view(l.table, l.id)} title={`Open ${o.name}`}>{o.icon} {o.name}</button><button type="button" className="chip-off" aria-label={`Unlink ${o.name}`} title="Unlink" onClick={() => onChange(links.filter(x => !sameLink(x, l)))}>✕</button></span>)}
      <LinkPick label={all.length ? 'Link something else as well' : 'Link to something'} button={all.length ? '+' : none} className={all.length ? 'link-more' : 'pick'} except={links} onPick={l => onChange([...links, l])} />
    </div>
  )
}
