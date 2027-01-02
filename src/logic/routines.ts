import type { Part, Repeat, Routine, Step } from './types'

// Routines: steps in a row, some of them in boxes that repeat.

export const GET_READY = 10
/** The sounds that are used unless another one is chosen. */
export const END_SOUND = 'bowl', STEP_SOUND = 'up', NO_SOUND = 'none'
const step = (id: string, name: string, icon: string, color: string, seconds: number | null, more: Partial<Step> = {}): Step => ({ id, kind: 'step', name, icon, color, seconds, wait: false, sound: '', links: [], focus: false, ...more })
const repeat = (id: string, times: number, items: Part[], rest = 0): Repeat => ({ id, kind: 'repeat', times, rest, items })
const routine = (id: string, order: number, name: string, icon: string, color: string, description: string, items: Part[], more: Partial<Routine> = {}): Routine =>
  ({ id, name, icon, color, description, order, hidden: false, groupId: null, createdAt: 0, sound: '', links: [], items, updatedAt: 0, deleted: false, ...more })

const TOMATO = '#c4302b', LEAF = '#0f8060', SKY = '#2f5bea', SUN = '#c2500a', DUSK = '#7a3fe0', GREY = '#6b7391'
const focus = (id: string) => step(id, 'Focus', '🍅', TOMATO, 1500, { focus: true, sound: 'bell' }), ready = (id: string) => step(id, 'Get ready', '⏳', GREY, GET_READY, { sound: 'tap' })
export const POMODORO = 'pomodoro', FULL_POMODORO = 'full-pomodoro'
/** The Dashboard counts their rounds, so they stay as they are. They can be hidden, not deleted. */
export const FIXED_ROUTINES = [POMODORO, FULL_POMODORO]
const BUILT_IN: Routine[] = [
  routine(POMODORO, 0, 'Pomodoro round', '🍅', TOMATO, '25 minutes of focus, then a break of 5.', [focus('focus'), step('break', 'Break', '☕', LEAF, 300, { sound: 'bowl' })]),
  routine(FULL_POMODORO, 1, 'Full Pomodoro', '🏅', TOMATO, 'Four rounds of 25 minutes with breaks of 5, and 15 at the end. After a break, the next round waits for you.', [
    repeat('rounds', 3, [focus('focus'), step('break', 'Break', '☕', LEAF, 300, { sound: 'bowl', wait: true })]), focus('last'), step('long', 'Long break', '🌳', LEAF, 900, { sound: 'bowl' }),
  ]),
  routine('tabata', 2, 'Tabata', '🏋️', SUN, '20 seconds all out, 10 seconds of rest, 8 times. That is one set, and there are five.', [
    ready('ready'), repeat('sets', 5, [repeat('rounds', 8, [step('work', 'Work', '🔥', SUN, 20, { sound: 'whistle' }), step('rest', 'Rest', '💧', SKY, 10, { sound: 'down' })])], 60),
  ], { sound: 'boxing' }),
  routine('box-breathing', 3, 'Box breathing', '🫁', SKY, 'In, hold, out, hold, four seconds each. Calms you down in two minutes.', [
    ready('ready'), repeat('breaths', 8, [step('in', 'Inhale', '🌬️', SKY, 4, { sound: 'in' }), step('hold', 'Hold', '✋', DUSK, 4, { sound: 'tap' }), step('out', 'Exhale', '🍃', LEAF, 4, { sound: 'out' }), step('hold2', 'Hold', '✋', DUSK, 4, { sound: 'tap' })]),
  ]),
]
/** The ones that come with the app, as they were changed, and one's own. */
export function routinesFrom(rows: Routine[]): Routine[] {
  const own = new Map(rows.map(r => [r.id, r]))
  return [...BUILT_IN.map(b => { const r = own.get(b.id); return !r ? b : FIXED_ROUTINES.includes(b.id) ? { ...b, icon: r.icon, color: r.color, hidden: r.hidden, updatedAt: r.updatedAt } : r }), ...rows.filter(r => !BUILT_IN.some(b => b.id === r.id))]
    .filter(r => !r.deleted).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt || a.id.localeCompare(b.id))
}

/** One step as it comes up, after everything that repeats is laid out. `of` says where in the repeats it is. */
export interface Turn { step: Step; of: string }
/** Laying out more than this would be a mistake, not a routine. */
export const MOST_TURNS = 2000
const REST = (r: Repeat): Step => ({ ...step(`${r.id}:rest`, 'Rest', '🛋️', GREY, r.rest), sound: 'small' })
export function countTurns(items: Part[]): number { return items.reduce((n, p) => n + (p.kind === 'step' ? 1 : p.times * countTurns(p.items) + (p.rest ? p.times - 1 : 0)), 0) }
const laid = new WeakMap<Part[], Turn[]>()
export function turnsOf(items: Part[]): Turn[] {
  let out = laid.get(items)
  if (!out) laid.set(items, (out = lay(items, '')))
  return out
}
function lay(items: Part[], of: string): Turn[] {
  const out: Turn[] = []
  for (const p of items) {
    if (p.kind === 'step') { out.push({ step: p, of }); continue }
    for (let i = 1; i <= p.times && out.length < MOST_TURNS; i++) {
      const where = p.times > 1 ? [of, `${i} of ${p.times}`].filter(Boolean).join(', ') : of
      // Not a loop over `push(...)`: a long list would be too many arguments.
      for (const t of lay(p.items, where)) out.push(t)
      if (p.rest && i < p.times) out.push({ step: REST(p), of: where })
    }
  }
  return out
}
/** How long it takes in seconds, and whether some steps have no time. */
export const lengthOf = (items: Part[]) => { let seconds = 0, open = false; for (const { step: s } of turnsOf(items)) if (s.seconds === null) open = true; else seconds += s.seconds; return { seconds, open } }
/** All steps, each once. */
export const stepsOf = (items: Part[]): Step[] => items.flatMap(p => (p.kind === 'step' ? [p] : stepsOf(p.items)))
/** A copy to start from: everything but its title and its emoji. */
export const copyRoutine = (r: Routine, id: string, now: number, order: number): Routine => {
  // A copy of a Pomodoro is an ordinary routine, and its rounds are not counted.
  const plain = (items: Part[]): Part[] => items.map(p => (p.kind === 'step' ? { ...p, focus: false } : { ...p, items: plain(p.items) }))
  return { ...r, id, name: '', icon: NEW_ROUTINE_ICON, hidden: false, deleted: false, createdAt: now, updatedAt: 0, order, items: plain(r.items) }
}
export const NEW_ROUTINE_ICON = '🔁'
/** What keeps a routine from being saved, in words. */
export function routineProblem(r: Pick<Routine, 'name' | 'items'>): string {
  const every = stepsOf(r.items), boxes = (items: Part[]): Repeat[] => items.flatMap(p => (p.kind === 'repeat' ? [p, ...boxes(p.items)] : []))
  return !r.name.trim() ? 'Give it a title.' : !every.length ? 'Add at least one step.' : every.some(s => !s.name.trim()) ? 'Give every step a name, or remove the empty ones.' : every.some(s => s.seconds !== null && !(s.seconds >= 1 && s.seconds <= 359_999)) ? 'A step takes between 1 second and 99 hours.'
    : boxes(r.items).some(b => !b.items.length) ? 'A Repeat box is empty. Put a step into it, or remove it.' : countTurns(r.items) > MOST_TURNS ? 'That is more than 2000 steps. Repeat it less often.' : ''
}
