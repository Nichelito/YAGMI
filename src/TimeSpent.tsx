import { useMemo } from 'react'
import { addDays, range, spokenTime, timeOn, type NoteLink } from './logic'
import { useApp } from './app-context'
import { AmountChart } from './charts'
import { count } from './ui'

/** How much time went into something, with everything under it. Shown once there is a log. */
export function TimeSpent({ link }: { link: NoteLink }) {
  const { data, today } = useApp(), per = useMemo(() => timeOn(data, link), [data.timeLogs, data.tasks, data.habits, data.goals, link.id])
  if (!per.size) return null
  const all = [...per.values()].reduce((a, b) => a + b, 0), days = range(addDays(today, -29), today), most = Math.max(...days.map(d => per.get(d) ?? 0)), hours = most >= 7200, size = hours ? 3600 : 60
  return <div className="time-spent"><h3>Time spent</h3><p className="hint">{spokenTime(all)} in total, on {count(per.size, 'day')}</p>{most > 0 ? <AmountChart target={null} unit={hours ? 'h' : 'min'} days={days.map(day => ({ day, amount: Math.round(((per.get(day) ?? 0) / size) * (hours ? 100 : 1)) / (hours ? 100 : 1) }))} /> : <p className="hint">Nothing in the last 30 days.</p>}</div>
}
