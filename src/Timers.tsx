import { useEffect, useRef, useState, type ReactNode } from 'react'
import { closestCenter, DndContext, pointerWithin, useDroppable, type CollisionDetection } from '@dnd-kit/core'
import { rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { addGroup, arrangeRoutines, deleteGroup, editGroup, saveRoutine } from './db'
import {
  FIXED_ROUTINES, grouped, hundredths, isRunning, lap, lengthOf, living, logName, logWhen, longer, nameDay, newStopwatch, newTimer, ownerOf, padParts, padSeconds, pause, resume, roundOf, shown, skip, spentOf, spokenTime, timeText, turnOf, turnsLeft, upTo,
  type Clock, type Group, type NoteLink, type Routine, type TimeLog,
} from './logic'
import { useApp } from './app-context'
import { useRoutineActions } from './ClockWindows'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { colorOf, LinkChips } from './LinkPick'
import { askDelete } from './LogParts'
import { ListBar, useListed } from './ListBar'
import { useDrag, usePress } from './press'
import { setPrefs, usePrefs, type TimerTab } from './prefs'
import { SoundPick } from './SoundPick'
import { hush } from './sounds'
import { Check, Choice, LineField, PopButton, readNumber, Sign } from './ui'

const TABS: readonly (readonly [TimerTab, string])[] = [['stopwatch', 'Stopwatch'], ['timer', 'Timer'], ['routine', 'Routines'], ['logs', 'Logs']]

// ---- What a clock looks like ----

/** Emoji, colour and name of what a clock is for right now: the step it is at, or the first thing it is linked to. */
export function useFace(c: Clock): { icon: string; color: string; name: string; of: string } {
  const { data } = useApp(), links = living(data, c.links), first = links[0], turn = turnOf(c), round = roundOf(c)
  if (c.routine && turn) return { icon: turn.step.icon || c.routine.icon, color: turn.step.color || c.routine.color, name: turn.step.name, of: round ? `Round ${round.n} of ${round.of}` : turn.of }
  return { icon: links.map(l => ownerOf(data, l)!.icon).join(' '), color: first ? colorOf(data, first) : '', name: first ? links.map(l => ownerOf(data, l)!.name).join(', ') : '', of: '' }
}
/** Calls back on every frame while something moves. */
function useFrames(on: boolean, f: () => void) {
  const last = useRef(f)
  last.current = f
  useEffect(() => {
    last.current()
    if (!on) return
    let id = 0
    const go = () => { last.current(); id = requestAnimationFrame(go) }
    id = requestAnimationFrame(go)
    return () => cancelAnimationFrame(id)
  })
}
/** The big numbers. They are written straight to the page, because they change too often for anything else. */
function Digits({ clock: c }: { clock: Clock }) {
  const big = useRef<HTMLSpanElement>(null), small = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null), fine = c.kind === 'stopwatch'
  useFrames(isRunning(c), () => {
    const now = Date.now(), s = shown(upTo(c, now), now), text = timeText(s.ms, s.down)
    if (big.current!.textContent !== text) { big.current!.textContent = text; big.current!.parentElement!.dataset.long = String(text.length > 6) }
    if (fine) small.current!.textContent = hundredths(s.ms)
    if (bar.current) bar.current.style.width = `${(1 - s.share) * 100}%`
  })
  return <><p className="digits" role="timer" aria-live="off"><span ref={big} />{fine && <small ref={small} />}</p>{(c.kind === 'timer' || (c.kind === 'routine' && turnOf(c)?.step.seconds != null)) && <div className="clock-bar" aria-hidden="true"><i ref={bar} /></div>}</>
}
const PLAY = 'M8 5.2v13.6l11-6.8z', PAUSE = 'M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z'
const Round = ({ on, name, onClick, disabled = false }: { on: boolean; name: string; onClick: () => void; disabled?: boolean }) => <button type="button" className="round" aria-label={name} title={name} disabled={disabled} onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={on ? PAUSE : PLAY} /></svg></button>
/** Left throws away, the middle starts and pauses, right goes on or finishes. The same for every clock. */
const Controls = ({ left, middle, right }: { left?: ReactNode; middle: ReactNode; right?: ReactNode }) => <div className="controls"><span>{left}</span>{middle}<span>{right}</span></div>

/** The screen stays on while a clock is looked at, where the browser can do that. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, over = false
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(l => { if (over) void l.release(); else lock = l }, () => { /* not allowed here */ }) }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release() }
  }, [on])
}
function Running({ clock: c }: { clock: Clock }) {
  const { data, sure, setClock, finishClock } = useApp(), face = useFace(c), runs = isRunning(c), turn = turnOf(c), over = c.ended !== null, open = c.routine && !over && (c.waits || turn?.step.seconds === null), next = turnsLeft(c)
  useAwake(runs)
  const drop = () => { const now = Date.now(), spent = spokenTime(spentOf(upTo(c, now), now) / 1000), what = c.kind === 'stopwatch'; sure({ title: what ? 'Reset the stopwatch?' : c.kind === 'timer' ? 'Delete this timer?' : 'Delete this session?', text: `${spent} will be gone, without a log. To keep it, pause and press Finish instead.`, yes: what ? 'Reset' : 'Delete', run: () => { hush(); setClock(null) } }) }
  const toggle = () => { const now = Date.now(); hush(); setClock(runs ? pause(c, now) : resume(c, now)) }
  useSpace(over ? finishClock : toggle)
  return (
    <section className="clock" data-kind={c.kind} data-runs={runs} data-plain={!face.color} style={paint(face.color || '#6b7391')} aria-label="The clock that runs now">
      {c.routine && <p className="clock-of">{c.routine.icon} {c.routine.name}{face.of && <span> · {face.of}</span>}</p>}
      {face.icon && <p className="clock-icon" aria-hidden="true" key={`${c.at}${face.icon}`}>{face.icon}</p>}
      {c.routine && <h2 className="clock-step" aria-live="polite">{over ? 'Done' : c.waits ? `${face.name} is over` : face.name}</h2>}
      <Digits clock={c} />
      {c.kind === 'timer' && !over && <button type="button" className="quiet longer" onClick={() => setClock(longer(c, Date.now()))}>+ 1:00</button>}
      {open && <button type="button" className="primary go-on" onClick={() => { const now = Date.now(); hush(); setClock(skip(c.since === null && !c.waits ? { ...c, since: now } : c, now)) }}>Continue{next[0] ? <span>: {next[0].step.icon} {next[0].step.name}</span> : ''}</button>}
      <LinkChips links={living(data, c.links)} onChange={links => setClock({ ...c, links })} />
      {over ? <button type="button" className="primary go-on" onClick={finishClock}>Save or discard the time</button> : (
        <Controls left={<button type="button" className="side danger-quiet" onClick={drop}>{c.kind === 'stopwatch' ? 'Reset' : 'Delete'}</button>}
          middle={<Round on={runs} name={runs ? 'Pause' : 'Go on'} onClick={toggle} />}
          right={runs ? (c.kind === 'stopwatch' ? <button type="button" className="side" onClick={() => setClock(lap(c, Date.now()))}>Lap</button> : c.kind === 'routine' ? <button type="button" className="side" title="The rest of this step isn’t counted" onClick={() => setClock(skip(c, Date.now()))}>Skip</button> : null)
            : <button type="button" className="side strong" onClick={finishClock}>Finish</button>} />
      )}
      {c.laps.length > 0 && <ol className="laps" aria-label="Laps">{c.laps.map((at, i) => { const own = at - (c.laps[i - 1] ?? 0); return <li key={i}><span>Lap {i + 1}</span><b>{timeText(own)}<small>{hundredths(own)}</small></b><span>{timeText(at)}<small>{hundredths(at)}</small></span></li> }).reverse()}</ol>}
      {c.routine && !over && next.length > 0 && <div className="coming"><p className="list-group">Then</p><ol>{next.slice(0, 4).map((t, i) => <li key={i}><span className="step-dot" style={paint(t.step.color)}>{t.step.icon || '·'}</span>{t.step.name}<small>{t.step.seconds === null ? '' : spokenTime(t.step.seconds)}</small></li>)}</ol>{next.length > 4 && <p className="hint">and {next.length - 4} more</p>}</div>}
    </section>
  )
}
/**
 * Is a key meant for something else? A button only counts when it was reached with the keyboard: one that was clicked
 * keeps the focus without anyone noticing, so it lets go of it.
 */
let clicked: Element | null = null
addEventListener('click', e => { if (e.detail) clicked = (e.target as Element).closest?.('button, a, summary') ?? null }, true)
function elsewhere(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement
  if (document.querySelector('dialog[open], .pop') || el.closest?.('input, textarea, [contenteditable]')) return true
  const button = el.closest?.('button, a, summary')
  if (!button) return false
  if (button !== clicked) return true
  el.blur()
  return false
}
/** The space bar starts and pauses. */
function useSpace(f: () => void) {
  const last = useRef(f)
  last.current = f
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key !== ' ' || e.repeat || elsewhere(e)) return; e.preventDefault(); last.current() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
}

// ---- Before it starts ----

const UNITS = [[1, 'seconds'], [60, 'minutes'], [3600, 'hours']] as const
/** A stopwatch has no end to ring at, but it can ring every so often. */
function RingEvery() {
  const { ringEvery, everySound } = usePrefs(), [size, setSize] = useState<number>(() => (ringEvery && ringEvery % 3600 === 0 ? 3600 : ringEvery && ringEvery % 60 ? 1 : 60)), [text, setText] = useState(String(ringEvery ? ringEvery / size : 10))
  const set = (t: string, s: number) => { const n = readNumber(t); setText(t); setSize(s); if (n && n * s >= 5) setPrefs({ ringEvery: Math.round(n * s) }) }
  return (
    <div className="ring-every">
      <Check on={ringEvery > 0} onChange={on => setPrefs({ ringEvery: on ? Math.max(5, Math.round((readNumber(text) || 10) * size)) : 0 })}>Ring again and again</Check>
      {ringEvery > 0 && <><div className="row"><span>Every</span><input className="text amount" inputMode="decimal" aria-label="How often" value={text} onChange={e => set(e.target.value, size)} /><Choice label="Unit" value={size} options={UNITS} onPick={s => set(text, s)} /></div><SoundPick label="Sound" value={everySound} onPick={everySound => setPrefs({ everySound })} /></>}
      <p className="hint">{ringEvery > 0 ? 'The stopwatch goes on meanwhile.' : 'The stopwatch is silent.'}</p>
    </div>
  )
}
const Bell = ({ on, label, children }: { on: boolean; label: string; children: ReactNode }) => <PopButton label={label} className={`tool bell ${on ? 'on' : ''}`} panel="bell-pop" button={<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4" />{!on && <path d="M4 4l16 16" />}</svg>}>{() => children}</PopButton>
function Stopwatch({ links, setLinks }: { links: NoteLink[]; setLinks: (l: NoteLink[]) => void }) {
  const { startClock, data } = useApp(), { ringEvery } = usePrefs(), start = () => startClock(newStopwatch(Date.now(), living(data, links)))
  useSpace(start)
  return (
    <section className="clock" data-plain="true" style={paint('#6b7391')}>
      <Bell on={ringEvery > 0} label="Ring every so often"><RingEvery /></Bell>
      <p className="digits idle" data-long="false"><span>0s</span><small>00</small></p>
      <LinkChips links={links} onChange={setLinks} />
      <Controls middle={<Round on={false} name="Start" onClick={start} />} />
    </section>
  )
}
function Countdown({ links, setLinks }: { links: NoteLink[]; setLinks: (l: NoteLink[]) => void }) {
  const { startClock, data } = useApp(), { endSound } = usePrefs(), [digits, setDigits] = useState(''), seconds = padSeconds(digits), now = useRef(digits)
  now.current = digits
  const type = (d: string) => setDigits(x => `${x}${d}`.replace(/^0+/, '').slice(0, 6)), start = () => { const s = padSeconds(now.current); if (s) startClock(newTimer(Date.now(), s, living(data, links))) }, go = useRef(start)
  go.current = start
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^(\d|Backspace|Delete|Escape|Enter)$/.test(e.key) || (elsewhere(e) && !(/^\d$/.test(e.key) && (e.target as Element).closest('button')))) return
      if (/^\d$/.test(e.key)) type(e.key)
      else if (e.key === 'Backspace') setDigits(x => x.slice(0, -1))
      else if (e.key === 'Delete' || e.key === 'Escape') setDigits('')
      else go.current()
      e.preventDefault()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  useSpace(start)
  const [h, m, s] = padParts(digits), filled = digits.length
  return (
    <section className="clock" data-plain="true" style={paint('#6b7391')}>
      <Bell on={endSound !== 'none'} label="The sound at the end"><p className="field-name">When it is over</p><SoundPick label="Sound at the end" value={endSound} onPick={endSound => setPrefs({ endSound })} /><p className="hint">Routines end with it too, unless they have their own.</p></Bell>
      <div className="typed"><p className="digits set" aria-label={`${Number(h)} hours, ${Number(m)} minutes, ${Number(s)} seconds`} aria-live="polite">{([[h, 'h', 4], [m, 'm', 2], [s, 's', 0]] as const).map(([v, u, at]) => <span key={u} data-on={filled > at}>{v}<small>{u}</small></span>)}</p>
        <Sign sign="erase" name="Take back the last digit" disabled={!digits} onClick={() => setDigits(digits.slice(0, -1))} /><Sign sign="close" name="Clear" disabled={!digits} onClick={() => setDigits('')} /></div>
      <div className="pad" role="group" aria-label="Number pad">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(d => <button type="button" key={d} data-key={d} onClick={() => type(d)}>{d}</button>)}</div>
      <LinkChips links={links} onChange={setLinks} />
      <Controls middle={<Round on={false} name="Start" disabled={!seconds} onClick={start} />} />
    </section>
  )
}

// ---- Routines ----

function Card({ routine: r }: { routine: Routine }) {
  const { timers, taken } = useApp(), a = useRoutineActions(r), press = usePress(() => { if (!taken()) timers({ what: 'start', routine: r.id }) }, a.edit), { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: r.id }), { seconds, open } = lengthOf(r.items)
  return (
    <li ref={setNodeRef} {...listeners} className="type-card" data-moving={isDragging} style={{ ...paint(r.color), transform: CSS.Translate.toString(transform), transition }}>
      <button className="type-open" {...press}><span className="type-icon">{r.icon}</span><span><strong>{r.name}</strong><small>{seconds ? spokenTime(seconds) : 'No set time'}{seconds && open ? ' or more' : ''}</small></span></button>
      <span className="signs"><Sign sign="dots" name={`Edit ${r.name}`} onClick={a.edit} /><Sign sign="copy" name={`Duplicate ${r.name}`} onClick={a.copy} /><Sign sign="hide" name={`Hide ${r.name}`} onClick={a.hide} /><Sign sign="trash" name={a.fixed ? `${r.name} can only be hidden` : `Delete ${r.name}`} red disabled={a.fixed} onClick={() => a.remove()} /></span>
    </li>
  )
}
const Cards = ({ list }: { list: Routine[] }) => <SortableContext items={list} strategy={rectSortingStrategy}><ul className="type-cards">{list.map(r => <Card key={r.id} routine={r} />)}</ul></SortableContext>
/** A place routines can be dropped on, also while it is empty. */
function Box({ id, empty, children }: { id: string; empty: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `in:${id}` })
  return <section ref={setNodeRef} className="routine-group" data-over={isOver}>{children}{empty && <p className="drop-here">Drag a routine here</p>}</section>
}
function GroupName({ group: g }: { group: Group }) {
  const { data, notify, timers } = useApp(), [name, setName] = useState(g.name), save = () => { if (!name.trim()) setName(g.name); else if (name.trim() !== g.name) void editGroup(g.id, { name: name.trim() }) }
  return (
    <div className="group-head"><EmojiPicker value={g.icon} onPick={icon => void editGroup(g.id, { icon })} label={`Emoji of ${g.name}`} optional />
      <LineField className="group-title" aria-label="Name of the group" value={name} maxLength={30} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <Sign sign="plus" name={`New routine in ${g.name}`} onClick={() => timers({ what: 'routine', id: null, groupId: g.id })} />
      <Sign sign="trash" red name={`Delete the group ${g.name}. Its routines stay`} onClick={() => void deleteGroup(g, data.routines).then(undo => notify({ text: `Deleted the group “${g.name}”. Its routines are still here.`, undo }))} /></div>
  )
}
// A card goes next to the card under it. Only an empty group is a target by itself.
const nearest: CollisionDetection = args => { const inside = pointerWithin(args), card = inside.find(c => !String(c.id).startsWith('in:')); return card ? [card] : inside.length ? inside : closestCenter(args) }
function Routines() {
  const { data, timers, notify } = useApp(), sensors = useDrag(), shownOnes = data.routines.filter(r => !r.hidden), hidden = data.routines.filter(r => r.hidden), fixed = shownOnes.filter(r => FIXED_ROUTINES.includes(r.id)), free = shownOnes.filter(r => !FIXED_ROUTINES.includes(r.id)), known = new Set(data.groups.map(g => g.id)), loose = free.filter(r => !r.groupId || !known.has(r.groupId))
  const show = (r: Routine) => { void saveRoutine({ ...r, hidden: false }); notify({ text: `“${r.name}” is back`, undo: () => void saveRoutine(r) }) }
  const drop = (id: string, over: string) => {
    const all = data.routines, r = all.find(x => x.id === id)!, to = over.startsWith('in:') ? null : all.find(x => x.id === over)!, groupId = to ? to.groupId : over.slice(3) || null, ids = all.map(x => x.id)
    if (FIXED_ROUTINES.includes(id) !== (to ? FIXED_ROUTINES.includes(to.id) : false)) return
    const rest = ids.filter(x => x !== id), at = to ? rest.indexOf(to.id) + (ids.indexOf(id) < ids.indexOf(to.id) && r.groupId === to.groupId ? 1 : 0) : rest.length
    void arrangeRoutines(all, [...rest.slice(0, at), id, ...rest.slice(at)], { id, groupId: FIXED_ROUTINES.includes(id) ? null : groupId })
  }
  return (
    <div className="routines">
      <DndContext sensors={sensors} collisionDetection={nearest} onDragEnd={({ active, over }) => { if (over && over.id !== active.id) drop(String(active.id), String(over.id)) }}>
        {fixed.length > 0 && <Cards list={fixed} />}
        {fixed.length > 0 && (free.length > 0 || data.groups.length > 0) && <hr className="type-line" />}
        {data.groups.map(g => { const own = free.filter(r => r.groupId === g.id); return <Box key={g.id} id={g.id} empty={!own.length}><GroupName group={g} />{own.length > 0 && <Cards list={own} />}</Box> })}
        {data.groups.length > 0 ? (loose.length > 0 || free.length > 0) && <Box id="" empty={!loose.length}><p className="group-name">Without a group</p>{loose.length > 0 && <Cards list={loose} />}</Box> : loose.length > 0 && <Cards list={loose} />}
      </DndContext>
      <div className="type-more">
        <button className="secondary" onClick={() => timers({ what: 'routine', id: null })}>+ New routine</button>
        <button className="secondary" onClick={() => void addGroup('New group', '📁', data.groups)}>+ New group</button>
        {hidden.length > 0 && <PopButton label="Hidden routines" className="quiet" panel="list" button={`Show a hidden one (${hidden.length})`}>{shut => hidden.map(r => <button key={r.id} onClick={() => { show(r); shut() }}>{r.icon} {r.name}</button>)}</PopButton>}
      </div>
    </div>
  )
}

// ---- Logs ----

function LogLine({ log: l }: { log: TimeLog }) {
  const { data, today, timers, sure, keepLog } = useApp(), edit = () => timers({ what: 'log', id: l.id }), press = usePress(edit, edit), day = nameDay(l.day, today), first = l.links[0]
  const names = l.links.map(k => { const o = ownerOf(data, k); return `${o?.icon ?? k.icon} ${o?.name ?? k.name}`.trim() }), remove = () => sure(askDelete(data, l, today, adds => keepLog(l, adds, null, { remove: true }))), what = names.join(', ') || `${l.icon} ${logName(l)}`.trim()
  return (
    <li className="task-line entry-line" style={paint((first && colorOf(data, first)) || '#6b7391')}>
      <button className="task-open" {...press}><span className="task-title"><strong>{what}</strong>{names.length > 0 && <span className="entry-text">{l.icon} {logName(l)}</span>}{l.rounds > 0 && <span className="entry-score">🍅 {l.rounds}</span>}</span></button>
      <span className="signs"><Sign sign="dots" name={`Edit the log of ${what}`} onClick={edit} /><Sign sign="trash" name={`Delete the log of ${what}`} red onClick={remove} /></span>
      <span className="log-time">{spokenTime(l.seconds)}</span>
      <span className="task-cell entry-day">{day[0].toUpperCase() + day.slice(1)}{logWhen(l) && `, ${logWhen(l)}`}</span>
    </li>
  )
}
function Logs() {
  const { data, today } = useApp(), { query } = usePrefs().lists.logs, [search, setSearch] = useState(''), [n, setN] = useState(60), words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const text = (l: TimeLog) => [logName(l), ...l.links.map(k => ownerOf(data, k)?.name ?? k.name)].join(' ').toLowerCase(), list = useListed('logs', data.timeLogs).filter(l => words.every(w => text(l).includes(w))), sum = list.reduce((s, l) => s + l.seconds, 0)
  useEffect(() => setN(60), [query, search])
  /** For one item, only its own share of a session. */
  const own = (l: TimeLog, id: string) => (query.group === 'item' && l.links.find(k => `${k.table}:${k.id}` === id)?.seconds) || l.seconds
  const groups = grouped('logs', list.slice(0, n), query.group, data, today).filter(g => g.items.length)
  return (
    <div className="logs">
      {data.timeLogs.length > 0 && <ListBar kind="logs"><input className="text search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search the logs" /></ListBar>}
      {list.length > 0 && <p className="hint log-sum">{spokenTime(sum)} in {list.length} {list.length === 1 ? 'log' : 'logs'}</p>}
      {groups.map(g => <section key={g.id} className="list-group-box">{g.name && <h2 className="group-name">{g.icon} {g.name} <span>{spokenTime(g.items.reduce((s, l) => s + own(l, g.id), 0))}</span></h2>}<ul className="task-lines">{g.items.map(l => <LogLine key={l.id} log={l} />)}</ul></section>)}
      {list.length > n && <button className="secondary more-entries" onClick={() => setN(n + 100)}>Show more</button>}
      {!list.length && <p className="hint">{data.timeLogs.length ? 'Nothing here with these filters.' : 'Nothing logged yet. Link a clock to what you do, and its time ends up here. Or add what you did without one.'}</p>}
    </div>
  )
}

export function Timers() {
  const { data, taken, timers } = useApp(), { timerTab } = usePrefs(), c = data.clock, [tab, setTab] = useState<TimerTab>(() => c?.kind ?? timerTab), [links, setLinks] = useState<NoteLink[]>([])
  // What runs is what you see, except while looking at the logs.
  const at = c && tab !== 'logs' ? c.kind : tab
  useEffect(() => { if (c) { setTab(t => (t === 'logs' ? t : c.kind)); setLinks([]) } }, [c?.started])
  const pick = (t: TimerTab) => { if (c && t !== 'logs' && t !== c.kind) { taken(); return } setTab(t); setPrefs({ timerTab: t }) }
  return (
    <div className="timers">
      <div className="page-head"><h1>Timers</h1>{at === 'logs' && <button className="primary" onClick={() => timers({ what: 'log', id: null })}>Add a log</button>}</div>
      <div className="timer-tabs"><Choice label="What to see" value={at} options={TABS} onPick={pick} /></div>
      {at === 'logs' ? <Logs /> : c ? <Running clock={c} /> : at === 'stopwatch' ? <Stopwatch links={links} setLinks={setLinks} /> : at === 'timer' ? <Countdown links={links} setLinks={setLinks} /> : <Routines />}
    </div>
  )
}
