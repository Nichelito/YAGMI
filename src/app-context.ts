import { createContext, useContext } from 'react'
import type { Data, Habit, Task } from './logic'

export const PAGES = ['Today', 'Habits', 'Plan', 'Projects', 'Goals', 'Dashboard', 'Settings'] as const
export type Page = (typeof PAGES)[number]
export interface Notice { text: string; undo?: () => void }
/** A place on screen to open a panel next to. */
export interface Spot { left: number; top: number; bottom: number }
export const spotOf = (el: Element): Spot => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom } }

export interface App {
  data: Data
  today: string
  notify: (n: Notice) => void
  go: (p: Page) => void
  openTask: (id: string, at: Spot) => void
  /** Records a habit for a day, with sound and animation. */
  setHabit: (h: Habit, day: string, value: number, from: Element) => void
  toggleTask: (t: Task, from: Element) => void
  removeTask: (t: Task) => void
}
export const AppContext = createContext<App>(null!)
export const useApp = () => useContext(AppContext)
