import { useEffect, useMemo, useState } from 'react'
import { excerpt, grouped, isComplete, longDate, nameDay, quotes, SCORE, scoreEmojis, scoreOf, searchable, type Entry } from './logic'
import { useApp } from './app-context'
import { Calendar } from './charts'
import { paint } from './colors'
import { ListBar, useList, useListed } from './ListBar'
import { usePress } from './press'
import { count } from './ui'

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
function Line({ entry: e }: { entry: Entry }) {
  const { today, journal } = useApp(), edit = () => journal({ what: 'write', template: e.templateId, day: e.day }), press = usePress(() => journal({ what: 'read', entry: e.id }), edit), score = e.templateId === SCORE ? scoreOf(e) : null
  const day = nameDay(e.day, today), text = excerpt(e)
  return (
    <li className="task-line entry-line" style={paint(e.color)}>
      <span className="entry-icon" aria-hidden="true">{e.icon}</span>
      <button className="task-open" {...press}><span className="task-title"><strong>{e.name}</strong>{score !== null && <span className="entry-score"> {scoreEmojis(e.day)[score - 1]}</span>}{text && <span className="entry-text">{text}</span>}</span></button>
      <button className="edit" aria-label={`Edit ${e.name}, ${day}`} title="Edit" onClick={edit}>⋯</button>
      {!isComplete(e) && <span className="tag incomplete">Incomplete</span>}
      <span className="task-cell entry-day" title={longDate(e.day)}>{day[0].toUpperCase() + day.slice(1)}</span>
    </li>
  )
}

export function Journal() {
  const { data, today, journal } = useApp(), { query, set, put, all: plain } = useList('journal'), [search, setSearch] = useState(''), [day, setDay] = useState<string | null>(null), [n, setN] = useState(60)
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const list = useListed('journal', data.entries).filter(e => (!day || e.day === day) && (!words.length || words.every(w => searchable(e).includes(w))))
  const perDay = useMemo(() => { const m = new Map<string, number>(); for (const e of data.entries) m.set(e.day, (m.get(e.day) ?? 0) + 1); return m }, [data.entries])
  const open = data.entries.filter(e => !isComplete(e)).length, clear = () => { setDay(null); setSearch(''); put({ view: null, query: { ...plain, where: [] } }) }
  const onlyOpen = () => { setDay(null); setSearch(''); set({ where: [[{ field: 'status', not: false, values: ['incomplete'] }]] }) }
  useEffect(() => setN(60), [query, search, day])
  const shown = list.slice(0, n), groups = grouped('journal', shown, query.group, data, today).filter(g => g.items.length)
  return (
    <div className="journal">
      <div className="page-head"><h1>Journal</h1><div className="row"><button className="quiet" onClick={() => journal({ what: 'template', id: null })}>Create new Template</button><button className="primary" onClick={() => journal({ what: 'pick' })}>Add Entry</button></div></div>
      <Quotes />
      {data.entries.length > 0 && (
        <div className="journal-past">
          <Calendar today={today} values={perDay} picked={day} onPick={d => setDay(d === day ? null : d)} scale={k => Math.min(k, 4)} caption={(k, d) => `${count(k, 'entry').replace('entrys', 'entries')} ${d}`} />
          <div className="journal-counts"><button onClick={clear} title="Show all entries"><b>{data.entries.length}</b><span>{data.entries.length === 1 ? 'entry' : 'entries'}</span></button><button onClick={onlyOpen} disabled={!open} title="Show what is incomplete"><b>{open}</b><span>incomplete</span></button></div>
        </div>
      )}
      <ListBar kind="journal">
        {day && <button className="pick chosen on" onClick={() => setDay(null)} aria-label="Show every day again">{longDate(day)} ✕</button>}
        <input className="text search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search the journal" />
      </ListBar>
      {groups.map(g => <section key={g.id} className="list-group-box">{g.name && <h2 className="group-name">{g.icon} {g.name}</h2>}<ul className="task-lines">{g.items.map(e => <Line key={e.id} entry={e} />)}</ul></section>)}
      {list.length > n && <button className="secondary more-entries" onClick={() => setN(n + 100)}>Show more</button>}
      {!list.length && <p className="hint">{data.entries.length ? 'Nothing here with these filters.' : 'Nothing written yet. Press Add Entry to start, it only takes a minute.'}</p>}
    </div>
  )
}
