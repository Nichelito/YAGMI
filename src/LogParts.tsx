import { useEffect, useState } from 'react'
import { changeOf, difference, effectOn, inUnit, logName, nameDay, ownerOf, sameLink, spokenTime, suggested, type Added, type Data, type Effect, type LogLink, type TimeLog } from './logic'
import { useApp, type Sure } from './app-context'
import { Check, number, readNumber } from './ui'

/** Gives a log another length. What was linked for all of it follows, and so do the amounts that come from the time. */
export function resized(data: Data, l: TimeLog, seconds: number): TimeLog {
  return { ...l, seconds, links: l.links.map(x => { if (x.seconds !== l.seconds) return x; const e = effectOn(data, x, l.day, l.links); return { ...x, seconds, amount: e.does === 'time' && x.amount !== null ? suggested(e, seconds) : x.amount } }) }
}
/** What a link starts with. */
export const withEffect = (data: Data, l: TimeLog, x: LogLink, all: LogLink[]): LogLink => ({ ...x, amount: suggested(effectOn(data, x, l.day, all), x.seconds) })

function NumberIn({ value, label, unit, onChange }: { value: number | null; label: string; unit: string; onChange: (n: number | null) => void }) {
  const shown = value === null ? '' : String(value), [text, setText] = useState(shown)
  // Follows a change from elsewhere, but not what is being typed.
  useEffect(() => { if (readNumber(text) !== value) setText(shown) }, [shown])
  return <label className="adds-field"><input className="text" inputMode="decimal" aria-label={label} value={text} placeholder="0" onFocus={e => e.target.select()} onChange={e => { setText(e.target.value); const n = readNumber(e.target.value); if (!e.target.value.trim()) onChange(null); else if (n !== null && n >= 0) onChange(n) }} /><span>{unit}</span></label>
}
/** One linked item: what will be added to it. `old` is how the log was saved before, so that its own part isn't counted twice. */
function Row({ log, link: x, old, only, onChange, onRemove }: { log: TimeLog; link: LogLink; old: TimeLog | null; only: boolean; onChange: (l: LogLink) => void; onRemove: () => void }) {
  const { data, today } = useApp(), o = ownerOf(data, x), e: Effect = effectOn(data, x, log.day, log.links), name = o?.name ?? x.name, had = old && old.day === log.day ? (old.links.find(k => sameLink(k, x))?.amount ?? 0) : 0, now = Math.round((e.now - (e.down ? -had : had)) * 100) / 100
  const then = Math.round((now + (x.amount ?? 0) * (e.down ? -1 : 1)) * 100) / 100, day = nameDay(log.day, today), when = x.table === 'goals' ? 'Now at' : day[0].toUpperCase() + day.slice(1)
  const time = <NumberIn label={`Time for ${name}, in minutes`} unit="min" value={inUnit(x.seconds, 60)} onChange={n => onChange({ ...x, seconds: Math.round((n ?? 0) * 60) })} />
  return (
    <li className="adds-row">
      <span className="adds-name"><b>{o?.icon ?? x.icon} {name}</b>
        {(e.does === 'time' || e.does === 'count') && <small>{when} {number(now)}{x.amount ? ` → ${number(then)}` : ''} {e.unit}</small>}
        {e.does === 'tick' && (now && !had ? <small>Already done {day}</small> : <Check on={!!x.amount} onChange={on => onChange({ ...x, amount: on ? 1 : null })}>Tick it as done</Check>)}</span>
      <span className="adds-plus">{e.does === 'none' ? '' : e.down ? '−' : e.does !== 'tick' ? '+' : ''}</span>
      {e.does === 'time' ? <NumberIn label={`Add to ${name}, in ${e.unit}`} unit={e.unit} value={x.amount} onChange={n => onChange({ ...x, amount: n, seconds: n === null ? x.seconds : Math.round(n * e.size) })} />
        : e.does === 'count' ? <span className="adds-two"><NumberIn label={`Add to ${name}${e.unit ? `, in ${e.unit}` : ''}`} unit={e.unit} value={x.amount} onChange={n => onChange({ ...x, amount: n })} />{time}</span> : time}
      {!only && <button type="button" className="chip-off" aria-label={`Unlink ${name}`} title="Unlink" onClick={onRemove}>✕</button>}
    </li>
  )
}
export function LogRows({ log, old = null, keepOne = false, onChange }: { log: TimeLog; old?: TimeLog | null; keepOne?: boolean; onChange: (l: TimeLog) => void }) {
  return log.links.length > 0 && <ul className="adds">{log.links.map(x => <Row key={`${x.table}:${x.id}`} log={log} link={x} old={old} only={keepOne && log.links.length === 1} onChange={n => onChange({ ...log, links: log.links.map(k => (k === x ? n : k)) })} onRemove={() => onChange({ ...log, links: log.links.filter(k => k !== x) })} />)}</ul>
}

// ---- Asking before a log changes something else ----

/** "Time outside, Saturday: 85 → 20 min" */
function lineOf(data: Data, a: Added, today: string) {
  const c = changeOf(data, a, today), day = nameDay(a.day, today)
  return `${c.icon} ${c.name}, ${day}: ${c.tick ? (c.to ? 'done' : 'not done any more') : `${number(c.from)} → ${number(c.to)} ${c.unit}`}`
}
const amountOf = (data: Data, all: Added[], today: string) => { const c = all.length === 1 ? changeOf(data, all[0], today) : null; return c && !c.tick ? `${number(Math.abs(all[0].by))} ${c.unit}`.trim() : 'it' }
export function askDelete(data: Data, log: TimeLog, today: string, run: (adds: Added[]) => void): Sure {
  const adds = difference(data, log, null), what = `${spokenTime(log.seconds)}, ${logName(log)}, ${nameDay(log.day, today)}.`
  if (!adds.length) return { title: 'Delete this log for good?', text: `${what} There is no way to get it back.`, yes: 'Delete for good', run: () => run([]) }
  const one = amountOf(data, adds, today)
  return { title: 'Delete this log for good?', text: `${what} It added something, and that can go too:`, lines: adds.map(a => lineOf(data, a, today)), yes: one === 'it' ? 'Delete, and take it off' : `Delete, and take ${one} off`, run: () => run(adds), other: { text: 'Delete the log only', run: () => run([]) } }
}
export function askSave(data: Data, old: TimeLog | null, adds: Added[], today: string, run: (adds: Added[]) => void): Sure {
  const one = amountOf(data, adds, today), more = adds.every(a => a.by > 0)
  return { title: old ? 'This changes more than the log' : 'This log adds something', text: old ? 'With this log, this changes too:' : 'With this log, this is added:', lines: adds.map(a => lineOf(data, a, today)), yes: one === 'it' ? 'Save all of it' : more ? `Save, and add ${one}` : `Save, and take ${one} off`, calm: true, run: () => run(adds), other: { text: 'Save the log only', run: () => run([]) } }
}
/** A log saved on its own added nothing new: only what it had already added before stays on record. */
export const unadded = (log: TimeLog, old: TimeLog | null): TimeLog => ({ ...log, links: log.links.map(x => ({ ...x, amount: (old && old.day === log.day && old.links.find(k => sameLink(k, x))?.amount) || null })) })
