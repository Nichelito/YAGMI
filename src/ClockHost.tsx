import { useEffect, useRef, useState } from 'react'
import { saveClock } from './db'
import { desk } from './desktop'
import { isRunning, shortTime, shown, spokenTime, turnOf, upTo, type Clock } from './logic'
import { useApp } from './app-context'
import { EndWindow, endOf } from './ClockWindows'
import { paint } from './colors'
import { usePrefs, type Page } from './prefs'
import { hush, isRinging, keepRinging, playSound, ring } from './sounds'
import { onTick } from './tick'
import { useFace } from './Timers'

const OPENED = Date.now(), TITLE = document.title
const textOf = (c: Clock, now: number) => { const s = shown(c, now); return shortTime(s.ms, s.down) }

/** Keeps the clock going on every page: brings it up to date, rings, and asks about its time in the end. */
export function ClockHost({ page, asking, ask }: { page: Page; asking: boolean; ask: (on: boolean) => void }) {
  const { data, go } = useApp(), c = data.clock, { endSound, ringEvery, everySound } = usePrefs(), last = useRef<Clock | null>(null), rang = useRef(0), [away, setAway] = useState(false), [greet, setGreet] = useState<Clock | null>(null), first = useRef(true)
  const end = c ? endOf(c, endSound) : '', every = useRef({ ringEvery, everySound, end })
  every.current = { ringEvery, everySound, end }

  /** Sounds for what changed, and the question once it is over. */
  const follow = (next: Clock, now: number) => {
    const was = last.current
    last.current = next
    const same = was && was.started === next.started
    if (next.ended !== null && (!same || was.ended === null)) {
      const missed = next.ended < OPENED
      setAway(missed)
      ask(true)
      // Whatever ended while nobody was here doesn't ring now.
      if (!missed && now - next.ended < 300_000) { ring(every.current.end, now); if (!document.hasFocus()) desk?.tell(next.routine ? `${next.routine.icon} ${next.routine.name} is done` : `Time is up: ${spokenTime(next.length / 1000)}`) }
    } else if (next.waits && !(same && was.waits)) { if (same) { ring(every.current.end, now); if (!document.hasFocus()) desk?.tell(`${turnOf(next)?.step.name} is over. Continue?`) } }
    else if (next.routine && next.since !== null && (same ? was.at !== next.at : now - next.started < 2000)) void playSound(turnOf(next)?.step.sound ?? '')
    if (next.ended === null && !next.waits) hush()
  }
  const beat = (now: number) => {
    keepRinging(now)
    const now0 = last.current
    if (!now0) return
    const next = upTo(now0, now)
    if (next !== now0) { follow(next, now); void saveClock(next) }
    const { ringEvery: n } = every.current
    if (next.kind === 'stopwatch' && n && next.since !== null) { const k = Math.floor(shown(next, now).ms / (n * 1000)); if (k > rang.current) void playSound(every.current.everySound); rang.current = k }
    if (isRunning(next)) document.title = `${textOf(next, now)} · ${TITLE}`
  }
  useEffect(() => {
    const now = Date.now()
    if (!c) { last.current = null; hush(); document.title = TITLE; return }
    const next = upTo(c, now)
    if (first.current) {
      // Just opened, and there is a clock.
      if (next.ended === null && page !== 'timers') setGreet(next)
      if (next.ended === null) last.current = next
    }
    if (next.kind === 'stopwatch') rang.current = ringEvery ? Math.floor(shown(next, now).ms / (ringEvery * 1000)) : 0
    follow(next, now)
    if (next !== c) void saveClock(next)
  }, [c])
  useEffect(() => { first.current = false }, [])
  const beats = !!c && (c.since !== null || c.ended !== null || c.waits), current = useRef(beat)
  current.current = beat
  useEffect(() => (beats ? onTick(now => current.current(now)) : undefined), [beats])
  // Any press answers the ringing.
  useEffect(() => { const quiet = () => { if (isRinging()) hush() }; addEventListener('pointerdown', quiet, true); addEventListener('keydown', quiet, true); return () => { removeEventListener('pointerdown', quiet, true); removeEventListener('keydown', quiet, true) } }, [])
  // The Linux app says so before it is closed.
  const runs = !!c && c.ended === null && (c.since !== null)
  useEffect(() => { void desk?.clock(runs) }, [runs])
  return <>{greet && c && c.ended === null && <StillThere clock={c} onClose={() => setGreet(null)} onGo={() => { setGreet(null); go('timers') }} />}{c && asking && (c.ended !== null || !isRunning(c)) && <EndWindow key={`${c.started}${c.ended}`} clock={c} away={away} later={() => ask(false)} />}</>
}
/** Just opened again, with a clock that was started before. */
function StillThere({ clock: c, onClose, onGo }: { clock: Clock; onClose: () => void; onGo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), face = useFace(c), now = useRef(Date.now()).current, s = shown(upTo(c, now), now), what = { stopwatch: 'stopwatch', timer: 'timer', routine: 'routine' }[c.kind]
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="ask" aria-label={`There is a ${what}`} onCancel={e => { e.preventDefault(); onClose() }}>
      <h2>{isRunning(c) ? `There’s a ${what} running` : `There’s a ${what} on pause`}</h2>
      <p>{[c.routine ? `${c.routine.icon} ${c.routine.name}: ${face.name}` : `${face.icon} ${face.name}`.trim(), `${shortTime(s.ms, s.down)}${s.down ? ' left' : ''}`].filter(Boolean).join(', ')}.</p>
      <div className="dialog-actions"><button className="secondary" onClick={onClose}>Stay here</button><button className="primary" autoFocus onClick={onGo}>Go to Timer</button></div>
    </dialog>
  )
}
/** The small clock at the top of every other page. */
export function MiniClock({ page, ask }: { page: Page; ask: () => void }) {
  const c = useApp().data.clock
  return c && page !== 'timers' ? <Mini clock={c} ask={ask} /> : null
}
function Mini({ clock: c, ask }: { clock: Clock; ask: () => void }) {
  const { go } = useApp(), face = useFace(c), text = useRef<HTMLSpanElement>(null), over = c.ended !== null
  useEffect(() => { const put = (now: number) => { if (text.current) text.current.textContent = over ? 'Done' : c.waits ? 'Next?' : textOf(upTo(c, now), now) }; put(Date.now()); return isRunning(c) ? onTick(put) : undefined }, [c])
  return <button type="button" className="mini-clock" style={paint(face.color || '#6b7391')} data-runs={isRunning(c)} data-asks={over || c.waits} title={over ? 'Save or discard the time' : `Go to the ${c.kind}${face.name ? `: ${face.name}` : ''}`} onClick={() => (over ? ask() : go('timers'))}><span aria-hidden="true">{face.icon.split(' ')[0] || '⏱️'}</span><span ref={text} /></button>
}
