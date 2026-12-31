import { createContext, useContext } from 'react'
import type { Checkin, Data, Habit, Point, Task } from './logic'
import type { Page } from './prefs'

export interface Notice { text: string; undo?: () => void }
/** A place on screen to open a panel next to. */
export interface Spot { left: number; top: number; bottom: number }
export const spotOf = (el: Element): Spot => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom } }

export interface App {
  data: Data
  today: string
  /** Momentum for every day since the start. */
  points: Point[]
  notify: (n: Notice) => void
  go: (p: Page) => void
  openTask: (id: string, at: Spot) => void
  own: (h: Habit) => Map<string, Checkin>
  /** Records a habit for a day, with sound and animation. */
  setHabit: (h: Habit, day: string, value: number, from: Element) => void
  toggleTask: (t: Task, from: Element) => void
  changeTask: (t: Task, change: Partial<Task>) => void
  removeTask: (t: Task) => void
}
export const AppContext = createContext<App>(null!)
export const useApp = () => useContext(AppContext)
