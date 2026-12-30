import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { editTask, loadAll, record, setDeleted } from './db'
import { daySummary, dayKey, levelFor, standing, tasksToday, toggled, type Level } from './logic'
import { celebrate, cheer, playDone, playStep, playUndo } from './feedback'
import { AppContext, PAGES, type App as Context, type Notice, type Page, type Spot } from './app-context'
import { Today } from './Today'
import { Habits } from './Habits'
import { Plan } from './Plan'
import { Projects } from './Projects'
import { Goals } from './Goals'
import { Dashboard } from './Dashboard'
import { Settings } from './Settings'
import { TaskPanel } from './TaskPanel'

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
const pageFromAddress = (): Page => PAGES.find(p => p.toLowerCase() === location.hash.slice(1)) ?? 'Today'
function usePage(): [Page, (p: Page) => void] {
  const [page, setPage] = useState(pageFromAddress)
  useEffect(() => {
    const read = () => { setPage(pageFromAddress()); scrollTo(0, 0) }
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])
  return [page, p => { location.hash = p.toLowerCase() }]
}

const VIEWS = { Today, Habits, Plan, Projects, Goals, Dashboard, Settings }

export function App() {
  const today = useToday()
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
    const sum = daySummary(data, today).all
    const finish = (from: Element, level: Level, opts: { counts: boolean; again?: boolean; icon?: string }) => {
      const delay = playDone(opts.again ? Math.max(0, sum.done - 1) : sum.done, level)
      cheer(from, level, delay, opts.icon)
      if (opts.counts && sum.total - sum.done === 1 && sum.total > 1) celebrate(delay)
    }
    return {
      data, today, notify, go,
      openTask: (id, at) => setPanel({ id, at }),
      setHabit(h, day, value, from) {
        const own = data.checkins.filter(c => c.habitId === h.id), old = own.find(c => c.day === day)
        const before = old?.level ?? 0, after: Level = value <= 0 ? 0 : h.measure ? levelFor(h.measure, value) : 2
        if (after > before) finish(from, after, { counts: day === today && !before && (!!old || standing(h, own, today).due), again: before > 0, icon: h.icon })
        else if (value > (old?.amount ?? 0)) playStep()
        else if (old) playUndo()
        void record(h, day, value)
      },
      toggleTask(t, from) {
        if (t.doneDay) playUndo()
        else finish(from, 2, { counts: tasksToday(data.tasks, today).some(x => x.id === t.id) })
        void editTask(t.id, toggled(t, today))
      },
      removeTask(t) {
        const ids = [t.id, ...data.tasks.filter(x => x.projectId === t.id).map(x => x.id)]
        void setDeleted(ids, true)
        notify({ text: `Deleted “${t.title || 'Untitled'}”`, undo: () => void setDeleted(ids, false) })
      },
    }
  }, [data, today])

  const View = VIEWS[page]
  useEffect(() => { document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [page])
  return (
    <div className="shell" data-page={page}>
      <header className="top">
        <span className="brand">YAGMI</span>
        <nav aria-label="Pages">
          {PAGES.map(p => <a key={p} href={`#${p.toLowerCase()}`} aria-current={p === page ? 'page' : undefined}>{p}</a>)}
        </nav>
      </header>
      <main>
        {result && !data && (
          <p>Your browser is blocking storage for this page, so nothing can be saved. Leave private browsing or allow site data, then reload.</p>
        )}
        {app && (
          <AppContext value={app}>
            <View />
            {panel && <TaskPanel key={panel.id} id={panel.id} at={panel.at} onClose={() => setPanel(null)} />}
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
