import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { checkinFor, editTask, loadAll, record, setDeleted, toggleTask } from './db'
import { daySummary, dayKey, momentum, ownOf, standing, toggled, type Data, type Level } from './logic'
import { celebrate, cheer, playDone, playStep, playUndo } from './feedback'
import { AppContext, type App as Context, type Notice, type Spot } from './app-context'
import { PAGES, usePrefs, type Page } from './prefs'
import { Menu } from './Menu'
import { Today } from './Today'
import { Habits } from './Habits'
import { Calendar } from './Calendar'
import { Tasks } from './Tasks'
import { Projects } from './Projects'
import { Goals } from './Goals'
import { Vision } from './Vision'
import { Dashboard } from './Dashboard'
import { Settings } from './Settings'
import { TaskPanel } from './TaskPanel'
import { Welcome } from './Welcome'

function useToday() {
  const [today, setToday] = useState(() => dayKey(new Date()))
  useEffect(() => {
    const check = () => setToday(dayKey(new Date()))
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [])
  return today
}
// The page is kept in the address, so that reloading and the back button work.
const pageFromAddress = (): Page => { const h = location.hash.slice(1); return h === 'plan' ? 'calendar' : (PAGES.find(p => p === h) ?? 'today') }
function usePage(): [Page, (p: Page) => void] {
  const [page, setPage] = useState(pageFromAddress)
  useEffect(() => {
    const read = () => { setPage(pageFromAddress()); scrollTo(0, 0) }
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])
  return [page, p => { location.hash = p }]
}

const VIEWS: Record<Page, () => React.JSX.Element> = { today: Today, dashboard: Dashboard, projects: Projects, tasks: Tasks, calendar: Calendar, vision: Vision, goals: Goals, habits: Habits, settings: Settings }

export function App() {
  const today = useToday()
  usePrefs()
  const [page, go] = usePage()
  const [notice, notify] = useState<Notice | null>(null)
  const [panel, setPanel] = useState<{ id: string; at: Spot } | null>(null)
  const result = useLiveQuery(() => loadAll().then(data => ({ data }), () => ({ data: null })), [])
  const data = result?.data

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => notify(null), 7000)
    return () => clearTimeout(t)
  }, [notice])

  const app = useMemo<Context | null>(() => {
    if (!data) return null
    const sum = daySummary(data, today, today).all
    /** Sound and emojis for something done. If it completes the day, the celebration follows. */
    const finish = (from: Element, level: Level, after: Data, again: boolean, icon = '') => {
      const then = daySummary(after, today, today).all
      const delay = playDone(again ? Math.max(0, sum.done - 1) : sum.done, level)
      cheer(from, level, delay, icon)
      if (sum.done < sum.total && then.total > 1 && then.done === then.total) celebrate(delay)
    }
    return {
      data, today, notify, go,
      points: momentum([...data.habits, ...data.pastHabits], data.checkins, today),
      openTask: (id, at) => setPanel({ id, at }),
      own: h => ownOf(data.checkins, h.id),
      setHabit(h, day, value, from) {
        if (day > today) return
        const entry = checkinFor(h, day, value), old = ownOf(data.checkins, h.id), own = new Map(old)
        if (entry.deleted) own.delete(day); else own.set(day, entry)
        const before = standing(h, old, day), now = standing(h, own, day)
        if (now.level > before.level) finish(from, now.level, { ...data, checkins: [...data.checkins.filter(c => c.id !== entry.id), entry] }, before.level > 0, h.icon)
        else if (value > before.amount && entry.amount !== null) playStep()
        else if (old.has(day)) playUndo()
        void record(h, day, value)
      },
      toggleTask(t, from) {
        const inList = !!data.tasks.find(p => p.id === t.projectId)?.persistent
        if (t.doneDay) playUndo()
        else finish(from, 2, { ...data, tasks: data.tasks.map(x => (x.id === t.id ? { ...x, ...toggled(t, today, inList) } : x)) }, false)
        void toggleTask(t, today, inList)
      },
      changeTask: (t, change) => void editTask(t, change, today),
      removeTask(t) {
        const ids = [t.id, ...data.tasks.filter(x => x.projectId === t.id).map(x => x.id)]
        void setDeleted(ids, true)
        notify({ text: `Deleted “${t.title || 'Untitled'}”`, undo: () => void setDeleted(ids, false) })
      },
    }
  }, [data, today])

  const View = VIEWS[page]
  return (
    <div className="shell" data-page={page}>
      <Menu page={page} />
      <main>
        {result && !data && <p>Your browser is blocking storage for this page, so nothing can be saved. Leave private browsing or allow site data, then reload.</p>}
        {app && (
          <AppContext value={app}>
            <View key={page} />
            {panel && <TaskPanel key={panel.id} id={panel.id} at={panel.at} onClose={() => setPanel(null)} />}
            <Welcome />
          </AppContext>
        )}
      </main>
      <div className="notice-area" role="status">
        {notice && (
          <div className="notice">
            <span>{notice.text}</span>
            {notice.undo && <button onClick={() => { notice.undo!(); notify(null) }}>Undo</button>}
          </div>
        )}
      </div>
    </div>
  )
}
