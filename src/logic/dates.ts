// Days are 'YYYY-MM-DD' strings in local time. The two display choices below are set from the preferences.
let weekStart = 1, hours24 = true
export function setCalendar(start: number, use24: boolean) { weekStart = start; hours24 = use24 }
export const firstWeekday = () => weekStart

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function toDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}
// Histories are walked day by day, so the day after and the weekday are worth remembering.
const after = new Map<string, string>(), weekdays = new Map<string, number>()
function remember<T>(known: Map<string, T>, day: string, find: () => T): T {
  let v = known.get(day)
  if (v === undefined) known.set(day, (v = find()))
  return v
}
export const addDays = (day: string, n: number): string => (n === 1 ? remember(after, day, () => shift(day, 1)) : shift(day, n))
function shift(day: string, n: number): string {
  const d = toDate(day)
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}
export function addMonths(day: string, n: number): string {
  const d = toDate(day)
  return dayKey(new Date(d.getFullYear(), d.getMonth() + n, 1))
}
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5)
export const weekday = (day: string) => remember(weekdays, day, () => toDate(day).getDay())
export function range(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
export const weekOf = (day: string, start = weekStart) => addDays(day, -((weekday(day) - start + 7) % 7))
export const monthOf = (day: string) => `${day.slice(0, 7)}-01`
export function monthEnd(day: string): string {
  const d = toDate(day)
  return dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}
/** ISO week number when weeks start on Monday. From Sunday, week 1 is the one with January 1. */
export function weekNumber(day: string): number {
  const key = addDays(weekOf(day), weekStart === 1 ? 3 : 6)
  return Math.floor(daysBetween(`${key.slice(0, 4)}-01-01`, key) / 7) + 1
}
/** Three months of weeks from the month of `day` on. A week belongs to the month its fourth day is in. */
export function quarterFrom(day: string): { month: string; weeks: string[] }[] {
  const start = addDays(weekOf(day), 3)
  return [0, 1, 2].map(i => {
    const month = addMonths(start, i)
    return { month, weeks: range(month, monthEnd(month)).filter(d => addDays(weekOf(d), 3) === d).map(d => weekOf(d)) }
  })
}

const say = (day: string, o: Intl.DateTimeFormatOptions) => toDate(day).toLocaleDateString('en', o)
/** Thursday, December 31 2026 */
export const longDate = (day: string) => `${say(day, { weekday: 'long' })}, ${say(day, { month: 'long' })} ${Number(day.slice(8))} ${day.slice(0, 4)}`
/** Dec 31 2026, or Dec 31 */
export const shortDate = (day: string, year = true) => `${say(day, { month: 'short' })} ${Number(day.slice(8))}${year ? ` ${day.slice(0, 4)}` : ''}`
/** Dec 28 – Jan 3 2027 */
export const dateSpan = (a: string, b: string) => `${shortDate(a, false)} – ${shortDate(b)}`
export const monthName = (day: string) => `${say(day, { month: 'long' })} ${day.slice(0, 4)}`
export const dayLetters = (day: string) => say(day, { weekday: 'short' })
/** today, tomorrow, Friday, Jan 12 ... */
export function nameDay(day: string, today: string): string {
  if (day === today) return 'today'
  if (day === addDays(today, 1)) return 'tomorrow'
  if (day === addDays(today, -1)) return 'yesterday'
  if (day > addDays(today, -7) && day < addDays(today, 7)) return say(day, { weekday: 'long' })
  return shortDate(day, day.slice(0, 4) !== today.slice(0, 4))
}

/** Reads times the way people type them: 9, 9:30, 930, 14h30, 2pm. */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2})(?:\s*[:h.]?\s*(\d{2}))?\s*h?\s*(am|pm)?$/i.exec(text.trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0), half = m[3]?.toLowerCase()
  if (half && (h < 1 || h > 12)) return null
  if (half) h = (h % 12) + (half === 'pm' ? 12 : 0)
  return h < 24 && min < 60 ? h * 60 + min : null
}
export function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24, m = String(minutes % 60).padStart(2, '0')
  return hours24 ? `${String(h).padStart(2, '0')}:${m}` : `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`
}
