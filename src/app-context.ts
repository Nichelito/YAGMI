import { createContext, useContext } from 'react'
import type { Added, Checkin, Clock, Data, Habit, NoteLink, Pending, Point, Task, TimeLog } from './logic'
import type { ClockWin } from './ClockWindows'
import type { JournalWin } from './JournalWindows'
import type { Page } from './prefs'

/** `keep` leaves it there until it is closed, and `busy` until something else comes. */
export interface Notice { text: string; undo?: () => void; keep?: boolean; busy?: boolean; act?: { text: string; run: () => void } }
/** Something that can't be taken back, to be confirmed first. */
/** `calm` when nothing gets lost. `other` is a second way to do it, and `only` leaves nothing but OK. */
export interface Sure { title: string; text: string; lines?: string[]; yes: string; run: () => void; calm?: boolean; only?: boolean; other?: { text: string; run: () => void } }
/** A place on screen to open a panel next to. */
export interface Spot { left: number; top: number; bottom: number }
export const spotOf = (el: Element): Spot => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom } }

/** Where an item is stored. Projects are tasks. The life statement is the vision 'me'. */
export type Table = NoteLink['table']
export type Kind = Table | 'projects'
/** What a new item starts with. */
/** `then` hears what was added. */
export interface Preset { day?: string; start?: number; visionId?: string; goalId?: string; projectId?: string; name?: string; then?: (l: NoteLink) => void }

export interface App {
  data: Data
  /** How many entries could not be read, and are left out of `data`. */
  unreadable: number
  today: string
  /** Momentum for every day since the start. */
  points: Point[]
  notify: (n: Notice) => void
  /** Asks before doing something that can't be taken back. */
  sure: (s: Sure) => void
  go: (p: Page) => void
  /** Opens the window that shows an item. `moving` shows where its open items can be moved to. */
  view: (table: Table, id: string, moving?: boolean) => void
  edit: (table: Table, id: string) => void
  create: (kind: Kind, preset?: Preset) => void
  /** Gives a goal its next target. */
  further: (goalId: string) => void
  /** Opens a window of the journal, or puts it in the place of the one that is open, or of all of them. */
  journal: (w: JournalWin, instead?: boolean | 'all') => void
  /** Back to the window before, or to the page. */
  back: () => void
  /** Completes a goal or a vision. Asks first when open items would lose their link. */
  complete: (table: 'goals' | 'visions', id: string, from: Element) => void
  own: (h: Habit) => Map<string, Checkin>
  /** Records a habit for a day, with sound and animation. */
  setHabit: (h: Habit, day: string, value: number, from: Element) => void
  toggleTask: (t: Task, from: Element) => void
  changeTask: (t: Task, change: Partial<Task>) => Promise<unknown>
  removeTask: (t: Task) => void
  /** Chooses the one thing of a day, or none. */
  frog: (day: string, id: string | null) => void
  /** Lets something wait, or ends that with null. */
  pend: (t: Task, p: Omit<Pending, 'since'> | null) => Promise<unknown>
  /** Opens a window of the timers. */
  timers: (w: ClockWin) => void
  /** Is there a clock already? Then it says so, and nothing else can start. */
  taken: () => boolean
  /** Starts a clock, unless there is one. */
  startClock: (c: Clock) => boolean
  setClock: (c: Clock | null) => void
  /** Asks what to do with the time of the clock. */
  finishClock: () => void
  /** Saves a log with what it adds, and cheers if that reached something. `clock` also ends the clock. */
  keepLog: (log: TimeLog, adds: Added[], from: Element | null, done?: { clock?: boolean; remove?: boolean }) => void
}
export const AppContext = createContext<App>(null!)
export const useApp = () => useContext(AppContext)
