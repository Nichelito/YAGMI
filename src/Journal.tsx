import { useEffect, useMemo, useState } from 'react'
import { eraseEntries, TRASH_DAYS } from './db'
import { dayKey, daysBetween, excerpt, grouped, isComplete, longDate, nameDay, quotes, SCORE, scoreOf, searchable, type Entry, type NotePlace } from './logic'
import { useApp } from './app-context'
import { Calendar } from './charts'
import { paint } from './colors'
import { useEntryActions } from './JournalWindows'
import { ListBar, useList, useListed } from './ListBar'
import { usePress } from './press'
import { Choice, count, Sign } from './ui'

const TWO_HOURS = 7_200_000, STARTED = Date.now()
/** Changes when the app starts, and every two hours after that. */
function useSeed() {
  const now = () => Math.floor(STARTED / 1000) + Math.floor((Date.now() - STARTED) / TWO_HOURS) * 104_729
  const [seed, setSeed] = useState(now)
  useEffect(() => { const t = setInterval(() => setSeed(now()), 60_000); return () => clearInterval(t) }, [])
  return seed | 0
}
function Quotes() {
  const { data, today } = useApp(), seed = useSeed(), name = data.profile?.name.trim(), all = useMemo(() => quotes(data, today, seed), [data.entries, today, seed])
  return all.length > 0 && <div className="quotes">{all.map(q => <figure key={q.day + q.text}><blockquote>“{q.text}”</blockquote><figcaption>– {name ? `${name}, ` : ''}{longDate(q.day)}</figcaption></figure>)}</div>
}
const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`
function Line({ entry: e, place }: { entry: Entry; place: NotePlace }) {
  const { today, journal } = useApp(), act = useEntryActions(e), trashed = e.trashed !== null, read = () => journal({ what: 'read', entry: e.id, trash: trashed }), edit = () => journal({ what: 'write', template: e.templateId, day: e.day })
  const press = usePress(read, trashed ? read : edit), score = e.templateId === SCORE ? scoreOf(e) : null, day = nameDay(e.day, today), text = excerpt(e), what = `${e.name}, ${day}`
  return (
    <li className="task-line entry-line" style={paint(e.color)}>
      <span className="entry-icon" aria-hidden="true">{e.icon}</span>
      <button className="task-open" {...press}><span className="task-title"><strong>{e.name}</strong>{score !== null && <span className="entry-score">{score}/5</span>}{text && <span className="entry-text">{text}</span>}</span></button>
      {!isComplete(e) && <span className="tag incomplete">Incomplete</span>}
      {e.archived && place === 'notes' && <span className="tag put-away">Archive</span>}
      <span className="signs">
        {trashed ? <><Sign sign="back" name={`Restore ${what}`} onClick={act.restore} /><Sign sign="trash" name={`Delete ${what} for good`} red onClick={act.erase} /></>
          : <><Sign sign="dots" name={`Edit ${what}`} onClick={edit} /><Sign sign={e.archived ? 'back' : 'archive'} name={`${e.archived ? 'Put back' : 'Archive'} ${what}`} onClick={act.archive} /><Sign sign="trash" name={`Delete ${what}`} red onClick={act.trash} /></>}
      </span>
      <span className="task-cell entry-day" title={longDate(e.day)}>{trashed ? `${count(Math.max(1, TRASH_DAYS - daysBetween(dayKey(new Date(e.trashed!)), today)), 'day')} left` : day[0].toUpperCase() + day.slice(1)}</span>
    </li>
  )
}

const PLACES: readonly (readonly [NotePlace, string])[] = [['notes', 'Entries'], ['archive', 'Archive'], ['trash', 'Trash']]
export function Journal() {
  const { data, today, journal, sure, notify } = useApp(), { query, set, put, all: plain } = useList('journal'), [search, setSearch] = useState(''), [day, setDay] = useState<string | null>(null), [n, setN] = useState(60), [place, setPlace] = useState<NotePlace>('notes')
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean), active = data.entries.filter(e => !e.archived)
  // A day chosen in the squares shows all that counts for it, the archive too.
  const here = place === 'trash' ? data.entryTrash : place === 'archive' ? data.entries.filter(e => e.archived) : day ? data.entries : active
  const list = useListed('journal', here).filter(e => (!day || e.day === day) && (!words.length || words.every(w => searchable(e).includes(w))))
  const perDay = useMemo(() => { const m = new Map<string, number>(); for (const e of data.entries) m.set(e.day, (m.get(e.day) ?? 0) + 1); return m }, [data.entries])
  const open = active.filter(e => !isComplete(e)).length, fresh = () => { setDay(null); setSearch(''); setPlace('notes') }
  const clear = () => { fresh(); put({ view: null, query: { ...plain, where: [] } }) }, onlyOpen = () => { fresh(); set({ where: [[{ field: 'status', not: false, values: ['incomplete'] }]] }) }
  useEffect(() => setN(60), [query, search, day, place])
  const shown = list.slice(0, n), groups = grouped('journal', shown, query.group, data, today).filter(g => g.items.length), gone = data.entryTrash
  return (
    <div className="journal">
      <div className="page-head"><h1>Journal</h1><div className="row"><button className="quiet" onClick={() => journal({ what: 'new' })}>Create new Template</button><button className="primary" onClick={() => journal({ what: 'pick' })}>Add Entry</button></div></div>
      <Quotes />
      {data.entries.length > 0 && (
        <div className="journal-past">
          <Calendar today={today} values={perDay} picked={day} onPick={d => { setDay(d === day ? null : d); setPlace('notes') }} scale={k => Math.min(k, 4)} caption={(k, d) => `${entries(k)} ${d}`} />
          <div className="journal-counts"><button onClick={clear} title="Show all entries"><b>{active.length}</b><span>{active.length === 1 ? 'entry' : 'entries'}</span></button><button onClick={onlyOpen} disabled={!open} title="Show what is incomplete"><b>{open}</b><span>incomplete</span></button></div>
        </div>
      )}
      <ListBar kind="journal">
        {day && <button className="pick chosen on" onClick={() => setDay(null)} aria-label="Show every day again">{longDate(day)} ✕</button>}
        <input className="text search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search the journal" />
      </ListBar>
      <div className="places"><Choice label="Where to look" value={place} options={PLACES} onPick={p => { setPlace(p); if (p !== 'notes') setDay(null) }} />
        {place === 'trash' && gone.length > 0 && <><p className="hint">Entries stay here for {TRASH_DAYS} days.</p><button className="quiet danger-quiet" onClick={() => sure({ title: 'Empty the trash?', text: `${entries(gone.length)} will be deleted for good. There is no way to get ${gone.length === 1 ? 'it' : 'them'} back.`, yes: 'Delete for good', run: () => { void eraseEntries(gone); notify({ text: `${entries(gone.length)} deleted for good` }) } })}>Empty the trash</button></>}</div>
      {groups.map(g => <section key={g.id} className="list-group-box">{g.name && <h2 className="group-name">{g.icon} {g.name}</h2>}<ul className="task-lines">{g.items.map(e => <Line key={e.id} entry={e} place={place} />)}</ul></section>)}
      {list.length > n && <button className="secondary more-entries" onClick={() => setN(n + 100)}>Show more</button>}
      {!list.length && <p className="hint">{here.length ? 'Nothing here with these filters.' : place === 'archive' ? 'Nothing archived. Put entries here that you want to keep, but not see every day.' : place === 'trash' ? 'The trash is empty.' : data.entries.length ? 'Everything is in the archive.' : 'Nothing written yet. Press Add Entry to start, it only takes a minute.'}</p>}
    </div>
  )
}
