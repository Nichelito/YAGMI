import { useEffect, useRef, useState, type FormEvent } from 'react'
import { deleteRoutine, newLogId, newRoutineId, resetRoutine, saveRoutine } from './db'
import { tap } from './feedback'
import {
  canKeep, clock as hour, copyRoutine, difference, draftLog, END_SOUND, FIXED_ROUTINES, isPomodoro, lengthOf, linkOf, living, longer, NEW_ROUTINE_ICON, newRoutine, parseTime, POMODORO, routineProblem, spokenTime, stepsOf, turnsOf,
  type Clock, type NoteLink, type Part, type Repeat, type Routine, type Step, type TimeLog,
} from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { LinkChips, LinkPick } from './LinkPick'
import { askDelete, askSave, LogRows, resized, unadded, withEffect } from './LogParts'
import { usePrefs } from './prefs'
import { SoundPick } from './SoundPick'
import { hush } from './sounds'
import { Check, Choice, ColorPick, count, DayPicker, LineField, Modal, readNumber, useSave } from './ui'

export type ClockWin = { what: 'start'; routine: string } | { what: 'routine'; id: string | null; from?: string; groupId?: string | null } | { what: 'log'; id: string | null }

const addLink = (data: Parameters<typeof linkOf>[0], log: TimeLog, l: NoteLink): TimeLog => { const x = linkOf(data, l, log.seconds), all = [...log.links, x]; return { ...log, links: [...log.links, withEffect(data, log, x, all)] } }

// ---- At the end ----

/** How long the working part of a Pomodoro round is. A round less is that much less time. */
const FOCUS = 1500

/** What to do with the time of a clock. `away` if it ended while the app was closed. `later` leaves the question for another moment. */
export function EndWindow({ clock: c, away, later }: { clock: Clock; away: boolean; later: () => void }) {
  const { data, setClock, keepLog, notify } = useApp(), now = useRef(c.ended ?? Date.now()).current, over = c.ended !== null
  const [log, setLog] = useState(() => draftLog(data, c, now, newLogId())), [linking, setLinking] = useState(false), head = useRef<HTMLHeadingElement>(null)
  // An item that was only just created is known a moment later.
  const waiting = useRef<NoteLink[]>([])
  const link = (l: NoteLink) => { if (living(data, [l]).length) setLog(x => addLink(data, x, l)); else waiting.current.push(l) }
  useEffect(() => { const there = living(data, waiting.current); if (!there.length) return; waiting.current = waiting.current.filter(l => !there.includes(l)); setLog(x => there.reduce((y, l) => addLink(data, y, l), x)) }, [data])
  // Nothing is chosen to start with: someone who is typing elsewhere must not answer by accident.
  useEffect(() => head.current!.focus(), [linking])
  const name = c.routine ? `${c.routine.icon} ${c.routine.name}` : '', time = spokenTime(log.seconds), simple = over && !log.links.length && !isPomodoro(log) && !linking, more = c.kind === 'timer' && over && <button type="button" className="secondary" onClick={() => { hush(); setClock(longer(c, Date.now())) }}>+1:00</button>
  const save = (from: Element) => { hush(); keepLog(log, difference(data, null, log), from, { clock: true }) }
  const discard = () => { hush(); setClock(null); notify({ text: `Discarded ${time}`, undo: () => setClock({ ...c, links: log.links.map(({ table, id }) => ({ table, id })) }) }) }
  const title = away && over ? `${name || 'A timer'} finished while you were away` : simple ? (name ? `${name} is done` : `Time is up: ${spokenTime(c.length / 1000)}`) : `${name ? `${name}: ` : ''}${time} done`
  return (
    <Modal name="the time of this clock" onClose={() => { hush(); later() }} className={`end-window ${simple ? 'offer-window' : ''}`}>
      {close => (
        <>
          <h2 ref={head} tabIndex={-1}>{simple && !name && '⏰ '}{title}</h2>
          {simple ? (
            <div className="end-simple"><button type="button" className="primary" onClick={() => { hush(); setClock(null) }}>Stop</button>{more}<button type="button" className="quiet" onClick={() => { hush(); setLinking(true) }}>Link it</button></div>
          ) : (
            <>
              {away && <p className="hint">It took {time}.</p>}
              {isPomodoro(log) && <div className="row rounds"><span className="row-name">🍅 Finished rounds</span><Stepper value={log.rounds} min={0} max={Math.max(c.rounds, 1)} label="Finished rounds" onChange={rounds => setLog(x => ({ ...resized(data, x, Math.max(0, x.seconds + (rounds - x.rounds) * FOCUS)), rounds }))} /></div>}
              {log.links.length > 0 ? <p className="hint">This will be added:</p> : <p className="hint">{isPomodoro(log) ? 'Link it to something, or save only the rounds.' : 'Link it to what you did, to keep this time.'}</p>}
              <LogRows log={log} onChange={setLog} />
              <LinkPick label={log.links.length ? '+ Link something else' : 'Link it to…'} className={log.links.length ? 'quiet add' : 'pick'} except={log.links} onPick={link} />
              <div className="dialog-actions">
                <button type="button" className="danger" onClick={discard}>Discard</button>
                <button type="button" className="quiet" onClick={close}>{over ? 'Later' : 'Cancel'}</button>{more}
                <button type="button" className="primary" disabled={!canKeep(log)} onClick={e => save(e.currentTarget)}>Save</button>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  )
}
export function Stepper({ value, min, max, label, onChange }: { value: number; min: number; max: number; label: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value)), set = (n: number) => onChange(Math.max(min, Math.min(max, n)))
  useEffect(() => setText(String(value)), [value])
  return <span className="stepper-field" role="group" aria-label={label}><button type="button" aria-label="One less" disabled={value <= min} onClick={() => set(value - 1)}>−</button><input inputMode="numeric" aria-label={label} value={text} onFocus={e => e.target.select()} onChange={e => { setText(e.target.value); const n = Number(e.target.value); if (Number.isInteger(n) && n >= min && n <= max) onChange(n) }} onBlur={() => setText(String(value))} /><button type="button" aria-label="One more" disabled={value >= max} onClick={() => set(value + 1)}>+</button></span>
}

// ---- Hours, minutes and seconds ----

const parts = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
/** A length of time in up to three small fields. `short` leaves out the seconds. */
function TimeFields({ value, label, short = false, onChange }: { value: number; label: string; short?: boolean; onChange: (seconds: number) => void }) {
  const [t, setT] = useState(() => parts(value).map(n => (n ? String(n) : '')))
  const sum = (x: string[]) => { const n = x.map(v => readNumber(v) ?? 0); return Math.round(n[0] * 3600 + n[1] * 60 + (short ? 0 : n[2])) }
  useEffect(() => { if (sum(t) !== (short ? value - (value % 60) : value)) setT(parts(value).map(n => (n ? String(n) : ''))) }, [value])
  return <span className="time-fields" role="group" aria-label={label}>{(short ? ['h', 'min'] : ['h', 'min', 's']).map((u, i) => <label key={u}><input className="text" inputMode="numeric" aria-label={`${label}: ${['hours', 'minutes', 'seconds'][i]}`} placeholder="0" maxLength={3} value={t[i]} onFocus={e => e.target.select()} onChange={e => { const n = t.map((v, k) => (k === i ? e.target.value.replace(/[^\d]/g, '') : v)); setT(n); onChange(sum(n)) }} /><span>{u}</span></label>)}</span>
}

// ---- A routine: before it starts ----

const lengthText = (items: Part[]) => { const { seconds, open } = lengthOf(items); return seconds ? `${spokenTime(seconds)}${open ? ', plus the steps without a time' : ''}` : 'as long as you want' }
function Overview({ items }: { items: Part[] }) {
  return <ul className="overview-steps">{items.map(p => p.kind === 'step' ? <li key={p.id}><span className="step-dot" style={paint(p.color)}>{p.icon || '·'}</span><span>{p.name}</span><small>{p.seconds === null ? 'until you continue' : spokenTime(p.seconds)}{p.wait && p.seconds !== null ? ', then waits' : ''}</small></li>
    : <li key={p.id} className="overview-repeat"><p>{p.times} times{p.rest ? `, ${spokenTime(p.rest)} between` : ''}</p><Overview items={p.items} /></li>)}</ul>
}
function StartRoutine({ routine: r }: { routine: Routine }) {
  const { data, back, startClock, go } = useApp(), [links, setLinks] = useState<NoteLink[]>(() => living(data, r.links)), inside = new Set(stepsOf(r.items).flatMap(s => living(data, s.links)).map(l => l.id)).size
  return (
    <Modal name={r.name} onClose={back} className="form-window">
      {close => (
        <>
          <h2>{r.icon} {r.name}</h2>
          <p className="hint">{[lengthText(r.items), count(turnsOf(r.items).length, 'step')].join(' · ')}</p>
          {r.description && <p className="intro">{r.description}</p>}
          <Overview items={r.items} />
          <div className="start-links"><p className="field-name">What is it for?</p><LinkChips links={links} onChange={setLinks} />{inside > 0 && <p className="hint">{inside === 1 ? 'One step has' : 'Some steps have'} a link of {inside === 1 ? 'its' : 'their'} own as well.</p>}</div>
          <div className="dialog-actions"><button className="secondary" onClick={close}>Cancel</button><button className="primary" autoFocus onClick={() => { if (startClock(newRoutine(Date.now(), r, links))) { back(); go('timers') } }}>Start</button></div>
        </>
      )}
    </Modal>
  )
}

// ---- A routine: making one ----

const key = () => Math.random().toString(36).slice(2, 9)
const blankStep = (color: string): Step => ({ id: `s${key()}`, kind: 'step', name: '', icon: '', color, seconds: 60, wait: false, sound: '', links: [], focus: false })
/** Changes one part, wherever it is. Null takes it out. */
const change = (items: Part[], id: string, f: (p: Part) => Part | null): Part[] => items.flatMap(p => { if (p.id === id) { const n = f(p); return n ? [n] : [] } return [p.kind === 'repeat' ? { ...p, items: change(p.items, id, f) } : p] })
/** Every step and box needs an id of its own in a copy, because times are counted by it. */
const renewed = (p: Part): Part => (p.kind === 'step' ? { ...p, id: `s${key()}` } : { ...p, id: `r${key()}`, items: p.items.map(renewed) })

function Moves({ name, up, down, onMove, onCopy, onRemove }: { name: string; up: boolean; down: boolean; onMove: (by: number) => void; onCopy: () => void; onRemove: () => void }) {
  return <span className="row moves">{(up || down) && <><button type="button" className="mini" aria-label={`Move ${name} up`} title="Move up" disabled={!up} onClick={() => onMove(-1)}>↑</button><button type="button" className="mini" aria-label={`Move ${name} down`} title="Move down" disabled={!down} onClick={() => onMove(1)}>↓</button></>}<button type="button" className="mini" aria-label={`Duplicate ${name}`} title="Duplicate" onClick={onCopy}>⧉</button><button type="button" className="mini danger-quiet" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}>✕</button></span>
}
function StepPart({ step: s, moves, onChange }: { step: Step; moves: React.ReactNode; onChange: (c: Partial<Step>) => void }) {
  const [more, setMore] = useState(s.wait || !!s.sound || s.links.length > 0)
  return (
    <section className="step-part" style={paint(s.color)}>
      <div className="row step-head">
        <EmojiPicker value={s.icon} onPick={icon => onChange({ icon })} label="Emoji of the step" optional />
        <LineField aria-label="Name of the step" placeholder="Name" value={s.name} maxLength={40} onChange={e => onChange({ name: e.target.value })} />{moves}
      </div>
      <div className="row"><Choice label="How long" value={s.seconds === null ? 0 : 1} options={[[1, 'Timed'], [0, 'Until I continue']]} onPick={v => onChange(v ? { seconds: 60 } : { seconds: null, wait: false })} />{s.seconds !== null && <TimeFields label="Time of the step" value={s.seconds} onChange={seconds => onChange({ seconds })} />}</div>
      {more ? (
        <div className="step-more">
          <ColorPick value={s.color} onPick={color => onChange({ color })} />
          <div className="row"><span className="row-name">Sound when it starts</span><SoundPick label="Sound when it starts" value={s.sound} standard="up" onPick={sound => onChange({ sound })} /></div>
          <div className="row"><span className="row-name">Counts for</span><LinkChips links={s.links} onChange={links => onChange({ links })} none="Nothing yet" /></div>
          {s.seconds !== null && <Check on={s.wait} onChange={wait => onChange({ wait })}>At the end, wait until I press Continue</Check>}
        </div>
      ) : <button type="button" className="quiet step-open" onClick={() => setMore(true)}>Colour, sound, link…</button>}
    </section>
  )
}
/** Steps and boxes, one below the other. A box holds more of the same, two levels deep at most. `onOut` takes something out of this box. */
function PartList({ items, deep, color, onChange, onOut }: { items: Part[]; deep: number; color: string; onChange: (items: Part[]) => void; onOut?: (p: Part, by: number) => void }) {
  /** A step that meets a box goes into it, and comes out at the other end. A box only changes places. */
  const move = (i: number, by: number) => {
    const all = [...items], [x] = all.splice(i, 1), next = items[i + by]
    if (!next) return onOut?.(x, by)
    if (x.kind === 'step' && next.kind === 'repeat') return onChange(all.map(p => (p === next ? { ...next, items: by > 0 ? [x, ...next.items] : [...next.items, x] } : p)))
    all.splice(i + by, 0, x)
    onChange(all)
  }, put = (p: Part, i = items.length) => { tap('create'); onChange([...items.slice(0, i), p, ...items.slice(i)]) }
  const set = (id: string, f: (p: Part) => Part | null) => onChange(change(items, id, f))
  return (
    <div className="part-list">
      {items.map((p, i) => {
        const moves = <Moves name={p.kind === 'step' ? p.name || 'this step' : 'this box'} up={i > 0 || !!onOut} down={i < items.length - 1 || !!onOut} onMove={by => move(i, by)} onCopy={() => put(renewed(p), i + 1)} onRemove={() => onChange(items.filter(x => x !== p))} />
        if (p.kind === 'step') return <StepPart key={p.id} step={p} moves={moves} onChange={c => set(p.id, x => ({ ...(x as Step), ...c }))} />
        const box = (c: Partial<Repeat>) => set(p.id, x => ({ ...(x as Repeat), ...c }))
        return (
          <section key={p.id} className="repeat-part">
            <div className="row repeat-head"><b>🔁 Repeat</b><Stepper value={p.times} min={1} max={99} label="How many times" onChange={times => box({ times })} /><span>times</span>{moves}</div>
            <PartList items={p.items} deep={deep + 1} color={color} onChange={x => box({ items: x })} onOut={(x, by) => { const all = items.map(y => (y === p ? { ...p, items: p.items.filter(k => k !== x) } : y)); all.splice(by > 0 ? i + 1 : i, 0, x); onChange(all) }} />
            <div className="row"><Check on={p.rest > 0} onChange={on => box({ rest: on ? 60 : 0 })}>Rest between</Check>{p.rest > 0 && <TimeFields label="Rest between" value={p.rest} onChange={rest => box({ rest: Math.max(1, rest) })} />}</div>
          </section>
        )
      })}
      <div className="row adds-part"><button type="button" className="secondary" onClick={() => put(blankStep(color))}>+ Step</button>{deep < 2 && <button type="button" className="secondary" onClick={() => put({ id: `r${key()}`, kind: 'repeat', times: 3, rest: 0, items: [blankStep(color)] })}>+ Repeat</button>}</div>
    </div>
  )
}
export function useRoutineActions(r: Routine) {
  const { sure, notify, timers } = useApp()
  return {
    fixed: FIXED_ROUTINES.includes(r.id), edit: () => timers({ what: 'routine', id: r.id }), copy: () => timers({ what: 'routine', id: null, from: r.id }),
    hide: () => { void saveRoutine({ ...r, hidden: true }); notify({ text: `“${r.name}” is hidden`, undo: () => void saveRoutine(r) }) },
    remove: (then?: () => void) => sure({ title: `Delete “${r.name}” for good?`, text: 'There is no way to get it back. The time you logged with it is kept. If you only want it off this page, hide it instead.', yes: 'Delete for good', run: () => { void deleteRoutine(r); then?.(); notify({ text: `“${r.name}” is gone for good` }) } }),
  }
}
function RoutineForm({ routine: old, from, groupId = null }: { routine: Routine | null; from?: Routine; groupId?: string | null }) {
  const { data, back, notify } = useApp(), { endSound } = usePrefs(), order = Math.max(-1, ...data.routines.map(r => r.order)) + 1, fixed = !!old && FIXED_ROUTINES.includes(old.id)
  const [r, setR] = useState<Routine>(() => old ?? (from ? { ...copyRoutine(from, newRoutineId(), Date.now(), order), items: from.items.map(renewed).map(function plain(p): Part { return p.kind === 'step' ? { ...p, focus: false } : { ...p, items: p.items.map(plain) } }) } : { id: newRoutineId(), name: '', description: '', icon: NEW_ROUTINE_ICON, color: '#2f5bea', order, hidden: false, groupId, createdAt: Date.now(), sound: '', links: [], items: [blankStep('#2f5bea')], updatedAt: 0, deleted: false }))
  const [problem, setProblem] = useState(''), saving = useSave(back), put = (c: Partial<Routine>) => { setR(x => ({ ...x, ...c })); setProblem('') }, act = useRoutineActions(old ?? r), same = r === old, builtIn = !!old && old.createdAt === 0
  const save = (e: FormEvent) => {
    e.preventDefault()
    const name = r.name.trim(), wrong = routineProblem(r) || (data.routines.some(x => x.id !== r.id && x.name.trim().toLowerCase() === name.toLowerCase()) ? 'There is already a routine with this title.' : '')
    if (wrong) return setProblem(wrong)
    const trim = (p: Part): Part => (p.kind === 'step' ? { ...p, name: p.name.trim() } : { ...p, items: p.items.map(trim) })
    saving(() => saveRoutine({ ...r, name, description: r.description.trim(), items: r.items.map(trim) }))
  }
  return (
    <Modal value={r} name={r.name.trim() || 'this routine'} onClose={back} className="form-window wide-dialog">
      {close => (
        <form onSubmit={save}>
          <h2>{old ? (fixed ? old.name : 'Edit routine') : from ? `A copy of ${from.name}` : 'New routine'}</h2>
          {fixed ? <><p className="hint">The Dashboard counts its rounds, so its times stay as they are. The emoji and the colour are yours to choose. For other times, duplicate it.</p><div className="row"><EmojiPicker value={r.icon} onPick={icon => put({ icon })} label="Emoji" /></div></> : (
            <>
              <div className="name-row"><EmojiPicker value={r.icon} onPick={icon => put({ icon })} label="Emoji" /><label className="field">Title<LineField autoFocus={!old} value={r.name} maxLength={40} placeholder="Morning routine" onChange={e => put({ name: e.target.value })} /></label></div>
              <label className="field">Description (optional)<LineField value={r.description} maxLength={140} onChange={e => put({ description: e.target.value })} /></label>
            </>
          )}
          <div><p className="field-name">Colour</p><ColorPick value={r.color} onPick={color => put({ color })} /></div>
          {!fixed && (
            <>
              <div><p className="field-name">Steps <span className="hint">{r.items.length ? lengthText(r.items) : ''}</span></p><PartList items={r.items} deep={0} color={r.color} onChange={items => put({ items })} /></div>
              <div className="row"><span className="row-name">Sound at the end</span><SoundPick label="Sound at the end" value={r.sound} standard={endSound} onPick={sound => put({ sound })} /></div>
              <div><p className="field-name">All of it counts for</p><LinkChips links={r.links} onChange={links => put({ links })} none="Nothing yet" /></div>
              {data.groups.length > 0 && <div><p className="field-name">Group</p><Choice label="Group" value={r.groupId ?? ''} options={[['', 'None'], ...data.groups.map(g => [g.id, `${g.icon} ${g.name}`.trim()] as [string, string])]} onPick={g => put({ groupId: g || null })} /></div>}
            </>
          )}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {old && !fixed && <button type="button" className="danger" onClick={() => act.remove(back)}>Delete</button>}
            {old && same && <><button type="button" className="quiet only-touch" onClick={act.copy}>Duplicate</button>{!old.hidden && <button type="button" className="quiet only-touch" onClick={() => { act.hide(); back() }}>Hide</button>}</>}
            {builtIn && old!.updatedAt > 0 && <button type="button" className="quiet" onClick={() => { void resetRoutine(old!.id); back(); notify({ text: `“${old!.name}” is back to how it came`, undo: () => void saveRoutine(old!) }) }}>Back to the original</button>}
            <button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary">{old ? 'Save changes' : 'Create routine'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

// ---- A log by hand ----

const ROUND = 1800
export function LogForm({ log: old }: { log: TimeLog | null }) {
  const { data, today, back, sure, keepLog } = useApp(), round = data.routines.find(r => r.id === POMODORO)!
  const [l, setL] = useState<TimeLog>(() => old ?? { id: newLogId(), kind: 'hand', name: '', icon: '', routineId: null, day: today, start: null, seconds: 1800, rounds: 0, laps: [], links: [], createdAt: Date.now(), updatedAt: 0, deleted: false })
  const [start, setStart] = useState(l.start === null ? '' : hour(l.start)), at = parseTime(start), tomato = isPomodoro(l), waiting = useRef<NoteLink[]>([])
  const link = (k: NoteLink) => { if (living(data, [k]).length) setL(x => addLink(data, x, k)); else waiting.current.push(k) }
  useEffect(() => { const there = living(data, waiting.current); if (!there.length) return; waiting.current = waiting.current.filter(k => !there.includes(k)); setL(x => there.reduce((y, k) => addLink(data, y, k), x)) }, [data])
  const problem = start.trim() && at === null ? 'Write the time like 14:30.' : l.seconds <= 0 ? 'Say how long it took.' : ''
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (problem || !canKeep(l)) return
    const next = { ...l, start: at }, adds = difference(data, old, next), from = e.currentTarget
    const keep = (x: TimeLog, a: typeof adds) => { keepLog(x, a, from); back() }
    if (adds.length) sure(askSave(data, old, adds, today, chosen => keep(chosen.length ? next : unadded(next, old), chosen))); else keep(next, [])
  }
  return (
    <Modal value={{ l, start }} name="this log" onClose={back} className="form-window">
      {close => (
        <form onSubmit={save}>
          <h2>{old ? 'Edit log' : 'Add a log'}</h2>
          {!old && <Choice label="Kind" value={tomato ? 1 : 0} options={[[0, 'Time'], [1, '🍅 Pomodoro']]} onPick={v => setL(x => (v ? { ...resized(data, x, ROUND), routineId: POMODORO, name: round.name, icon: round.icon, rounds: 1 } : { ...x, routineId: null, name: '', icon: '', rounds: 0 }))} />}
          {tomato && <div className="row rounds"><span className="row-name">Finished rounds</span><Stepper value={l.rounds} min={1} max={40} label="Finished rounds" onChange={rounds => setL(x => ({ ...(x.seconds === x.rounds * ROUND ? resized(data, x, rounds * ROUND) : x), rounds }))} /></div>}
          <div className="row"><span className="row-name">When</span><DayPicker label="Day" value={l.day} max={today} onPick={day => setL(x => ({ ...x, day }))} /><input className="text time" aria-label="Time it started" placeholder="Any time" value={start} onChange={e => setStart(e.target.value)} /></div>
          <div className="row"><span className="row-name">How long</span><TimeFields label="How long" short value={l.seconds} onChange={s => setL(x => resized(data, x, s))} /></div>
          <div><p className="field-name">What was it for?</p><LogRows log={l} old={old} keepOne={!tomato} onChange={setL} /><LinkPick label={l.links.length ? '+ Link something else' : 'Link it to…'} className={l.links.length ? 'quiet add' : 'pick'} except={l.links} onPick={link} /></div>
          {l.laps.length > 0 && <p className="hint">{count(l.laps.length, 'lap')}: {l.laps.map((x, i) => spokenTime((x - (l.laps[i - 1] ?? 0)) / 1000)).join(', ')}</p>}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {old && <button type="button" className="danger" onClick={() => sure(askDelete(data, old, today, adds => { keepLog(old, adds, null, { remove: true }); back() }))}>Delete</button>}
            <button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={!!problem || !canKeep(l)}>{old ? 'Save changes' : 'Add log'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export function ClockWindow({ w }: { w: ClockWin }) {
  const { data } = useApp(), find = (id?: string | null) => data.routines.find(r => r.id === id)
  if (w.what === 'start') { const r = find(w.routine); return r ? <StartRoutine routine={r} /> : null }
  if (w.what === 'routine') return <RoutineForm routine={find(w.id) ?? null} from={find(w.from)} groupId={w.groupId} />
  return <LogForm log={data.timeLogs.find(l => l.id === w.id) ?? null} />
}
/** The sound a clock ends with. */
export const endOf = (c: Clock, standard: string) => c.routine?.sound || standard || END_SOUND
