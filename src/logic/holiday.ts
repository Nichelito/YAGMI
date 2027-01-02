import { addDays, range } from './dates'
import type { Holiday } from './types'

// Holiday mode touches every rule about days, so it is known everywhere, like the first day of the week.
let all: Holiday[] = [], known = new Map<string, boolean>()
/** Gives back the same list until it is set again, so that what was worked out with it can be kept. */
export const holidays = () => all
export function setHolidays(list: Holiday[]) { if (list !== all) { all = list; known = new Map() } }
export function isHoliday(day: string): boolean {
  if (!all.length) return false
  let on = known.get(day)
  if (on === undefined) known.set(day, (on = all.some(h => h.from <= day && (h.to === null || day <= h.to))))
  return on
}
export const anyHoliday = (from: string, to: string) => all.some(h => h.from <= to && (h.to === null || h.to >= from))
export const holidayDays = (from: string, to: string) => (anyHoliday(from, to) ? range(from, to).filter(isHoliday).length : 0)
/** The one that goes on now. */
export const currentHoliday = (list: Holiday[]) => list.find(h => h.to === null) ?? null
/**
 * What pressing the switch changes. Both the day it is switched on and the day it is switched off are free. On and off on
 * the same day never happened, and on again on the day it was switched off simply goes on.
 */
export function switchHoliday(list: Holiday[], today: string, id: string): { id: string; change: Partial<Holiday> } {
  const now = currentHoliday(list)
  if (now) return { id: now.id, change: now.from >= today ? { to: addDays(now.from, -1), deleted: true } : { to: today } }
  const last = list.find(h => h.to === today)
  return last ? { id: last.id, change: { to: null } } : { id, change: { from: today, to: null, deleted: false } }
}
