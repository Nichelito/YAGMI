import { dayKey } from './dates'
import { turnsOf, type Turn } from './routines'
import type { Clock, NoteLink, Routine } from './types'

// The clock. Nothing here ticks: everything follows from when it was set going and what time it is now.

export const CLOCK = 'now', MINUTE = 60_000
const blank = (kind: Clock['kind'], now: number, links: NoteLink[]): Clock =>
  ({ id: CLOCK, kind, started: now, ran: 0, since: now, length: 0, laps: [], links, routine: null, at: 0, waits: false, spent: {}, rounds: 0, ended: null, updatedAt: now, deleted: false })
export const newStopwatch = (now: number, links: NoteLink[]): Clock => blank('stopwatch', now, links)
export const newTimer = (now: number, seconds: number, links: NoteLink[]): Clock => ({ ...blank('timer', now, links), length: seconds * 1000 })
export const newRoutine = (now: number, r: Routine, links: NoteLink[]): Clock => ({ ...blank('routine', now, links), routine: { id: r.id, name: r.name, icon: r.icon, color: r.color, sound: r.sound, items: r.items } })

const turns = (c: Clock): Turn[] => (c.routine ? turnsOf(c.routine.items) : [])
/** The step a routine is at. */
export const turnOf = (c: Clock): Turn | null => turns(c)[Math.min(c.at, turns(c).length - 1)] ?? null
/** Which round a Pomodoro is at, and how many it has. */
export function roundOf(c: Clock): { n: number; of: number } | null {
  const all = turns(c), of = all.filter(t => t.step.focus).length
  return of > 1 ? { n: all.slice(0, c.at + 1).filter(t => t.step.focus).length, of } : null
}
export const turnsLeft = (c: Clock): Turn[] => turns(c).slice(c.at + 1)
/** How long the step, or the whole of it, has run. */
const going = (c: Clock, now: number) => c.ran + (c.since === null ? 0 : Math.max(0, now - c.since))
const credit = (c: Clock, ms: number): Record<string, number> => { const id = turnOf(c)?.step.id; return id ? { ...c.spent, [id]: (c.spent[id] ?? 0) + ms } : c.spent }

/** Brings a clock up to date: over the steps that are over by now, and to its end. Gives back the same one if nothing happened. */
export function upTo(c: Clock, now: number): Clock {
  if (c.since === null || c.ended !== null) return c
  if (c.kind === 'timer') return going(c, now) >= c.length ? { ...c, ended: c.since + c.length - c.ran, ran: c.length, since: null } : c
  if (c.kind === 'stopwatch') return c
  const all = turns(c)
  while (c.since !== null) {
    const s = all[c.at].step
    if (s.seconds === null || going(c, now) < s.seconds * 1000) return c
    const over = c.since + s.seconds * 1000 - c.ran, done = { spent: credit(c, s.seconds * 1000), rounds: c.rounds + (s.focus ? 1 : 0) }
    if (c.at === all.length - 1) return { ...c, ...done, ran: s.seconds * 1000, since: null, ended: over }
    // What was spent is written down, so that nothing is counted twice when it goes on.
    if (s.wait) return { ...c, ...done, ran: s.seconds * 1000, since: null, waits: true }
    c = { ...c, ...done, at: c.at + 1, ran: 0, since: over }
  }
  return c
}
/** What the big numbers show: time gone by, or time left. */
export function shown(c: Clock, now: number): { ms: number; down: boolean; share: number } {
  const ms = going(c, now), whole = c.kind === 'timer' ? c.length : c.kind === 'routine' ? (turnOf(c)?.step.seconds ?? null) : null, all = c.kind === 'timer' ? c.length : whole === null ? null : whole * 1000
  return all === null ? { ms, down: false, share: 0 } : { ms: Math.max(0, all - ms), down: true, share: all ? Math.min(1, ms / all) : 1 }
}
/** All the time that was really spent, without waiting and skipping. */
export function spentOf(c: Clock, now: number): number {
  if (c.kind !== 'routine') return going(c, now)
  return Object.values(c.spent).reduce((a, b) => a + b, 0) + (c.waits || c.ended !== null ? 0 : going(c, now))
}
/** Time spent in each step, the one it is at included. */
export const spentBy = (c: Clock, now: number): Record<string, number> => (c.kind === 'routine' && !c.waits && c.ended === null ? credit(c, going(c, now)) : c.spent)
export const isRunning = (c: Clock) => c.since !== null

export const pause = (c: Clock, now: number): Clock => { const u = upTo(c, now); return u.since === null ? u : { ...u, ran: going(u, now), since: null } }
/** Goes on after a pause, or to the next step when that was waited for. */
export const resume = (c: Clock, now: number): Clock => (c.ended !== null || c.since !== null ? c : c.waits ? { ...c, waits: false, at: c.at + 1, ran: 0, since: now } : { ...c, since: now })
export const lap = (c: Clock, now: number): Clock => ({ ...c, laps: [...c.laps, going(c, now)] })
/** Goes to the next step. What was really spent in this one counts, the rest doesn't, and neither does its round. */
export function skip(c: Clock, now: number): Clock {
  const u = upTo(c, now)
  if (u.ended !== null || !u.routine) return u
  if (u.waits) return resume(u, now)
  const spent = credit(u, going(u, now)), on = u.since !== null
  return u.at >= turns(u).length - 1 ? { ...u, spent, since: null, ended: now } : { ...u, spent, at: u.at + 1, ran: 0, since: on ? now : null }
}
/** A minute more, also once it is over. */
export const longer = (c: Clock, now: number): Clock => { const u = upTo(c, now); return u.ended === null ? { ...u, length: u.length + MINUTE } : { ...u, length: u.length + MINUTE, ended: null, since: now } }
/** The day a session counts for is the one it began on. */
export const clockDay = (c: Clock) => dayKey(new Date(c.started))

// ---- Time in words ----

const two = (n: number) => String(n).padStart(2, '0')
/** 0s, 12s, 1m05s, 1h05m12s. Counting down goes up to the next second, so that it shows 0 only at the end. */
export function timeText(ms: number, down = false): string {
  const s = down ? Math.ceil(ms / 1000) : Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
  return h ? `${h}h${two(m)}m${two(s % 60)}s` : m ? `${m}m${two(s % 60)}s` : `${s}s`
}
export const hundredths = (ms: number) => two(Math.floor(ms / 10) % 100)
/** For small places: 0:12, 25:10, 1:05:12. */
export function shortTime(ms: number, down = false): string {
  const s = down ? Math.ceil(ms / 1000) : Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
}
/** 45 s, 25 min, 1 h 05 min. Seconds only matter for short ones. */
export function spokenTime(seconds: number): string {
  const s = Math.round(seconds)
  if (s < 60) return `${s} s`
  if (s < 600 && s % 60) return `${Math.floor(s / 60)} min ${s % 60} s`
  const m = Math.round(s / 60), h = Math.floor(m / 60)
  return h ? `${h} h${m % 60 ? ` ${two(m % 60)} min` : ''}` : `${m} min`
}
/** Up to six digits typed on the pad fill it from the right: 8000 is 80 minutes. */
export const padParts = (digits: string) => { const d = digits.padStart(6, '0'); return [d.slice(0, 2), d.slice(2, 4), d.slice(4)] as const }
export const padSeconds = (digits: string) => { const [h, m, s] = padParts(digits).map(Number); return h * 3600 + m * 60 + s }
