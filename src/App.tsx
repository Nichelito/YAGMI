import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { checkinFor, completeGoal, completeVision, editTask, loadAll, record, saveTask, setDeleted, setFrogs } from './db'
import { chooseFrog, daySummary, dayKey, goalState, isFrog, momentum, openUnder, ownOf, standing, toggled, type Data, type Level } from './logic'
import { celebrate, cheer, frogRain, playDone, playStep, playUndo } from './feedback'
import { AppContext, type App as Context, type Notice } from './app-context'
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
import { Notes } from './Notes'
import { Settings } from './Settings'
import { Welcome } from './Welcome'
import { Guard, Windows, type Win } from './Windows'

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

const VIEWS: Record<Page, () => React.JSX.Element> = { today: Today, dashboard: Dashboard, projects: Projects, tasks: Tasks, calendar: Calendar, vision: Vision, goals: Goals, habits: Habits, notes: Notes, settings: Settings }

/** Says what just happened, on top of whatever is open. */
function NoticeArea({ notice, onDone }: { notice: Notice | null; onDone: () => void }) {
  const [host, setHost] = useState<Element>(document.body)
  // A window makes the page behind it unreachable, so the message has to be inside of it.
  useLayoutEffect(() => { const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body; if (top !== host) setHost(top) })
  return createPortal(
    <div className="notice-area" role="status">
      {notice && <div className="notice"><span>{notice.text}</span>{notice.undo && <button onClick={() => { notice.undo!(); onDone() }}>Undo</button>}</div>}
    </div>, host)
}
type Asked = { table: 'goals' | 'visions'; id: string; from: Element }

export function App() {
  const today = useToday()
  usePrefs()
  const [page, go] = usePage()
  const [notice, notify] = useState<Notice | null>(null)
  const [stack, setStack] = useState<Win[]>([])
  const [asked, setAsked] = useState<Asked | null>(null)
  const result = useLiveQuery(() => loadAll().then(data => ({ data }), () => ({ data: null })), [])
  const data = result?.data

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => notify(null), 7000)
    return () => clearTimeout(t)
  }, [notice])

  // What is deleted while it is open closes with it.
  useEffect(() => {
    if (!data) return
    const there = (w: Win) => w.mode === 'new' || (w.id === 'me' ? w.table === 'visions' : data[w.table].some(x => x.id === w.id))
    setStack(s => (s.every(there) ? s : s.filter(there)))
  }, [data])
  useEffect(() => setStack([]), [page])
  const finishLink = ({ table, id, from }: Asked) => {
    const goal = table === 'goals' && data?.goals.find(g => g.id === id), vision = table === 'visions' && data?.visions.find(v => v.id === id)
    if (!data || !(goal || vision)) return
    cheer(from, 3)
    celebrate(0)
    // The celebration is on the page, so the windows make way for it.
    setStack([])
    void (goal ? completeGoal(goal, goalState(data, goal, today).value, data, today) : completeVision(vision as Data['visions'][number], data, today)).then(undo => notify({ text: goal ? `Completed “${goal.name}”` : `Achieved “${(vision as Data['visions'][number]).name}”`, undo }))
  }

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
      view: (table, id, moving = false) => setStack(s => [...s, { mode: 'view', table, id, moving }]),
      edit: (table, id) => setStack(s => [...s, { mode: 'edit', table, id }]),
      create: (kind, preset = {}) => setStack(s => [...s, { mode: 'new', kind, preset }]),
      further: id => setStack(s => [...s, { mode: 'further', table: 'goals', id }]),
      back: () => setStack(s => s.slice(0, -1)),
      complete(table, id, from) {
        const u = openUnder(data, table === 'goals' ? { goalId: id } : { visionId: id })
        if (u.goals.length + u.habits.length + u.tasks.length) setAsked({ table, id, from })
        else finishLink({ table, id, from })
      },
      frog: (day, id) => void setFrogs(chooseFrog(data.tasks, day, id, today)),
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
        const inList = !!data.tasks.find(p => p.id === t.projectId)?.persistent, frog = isFrog(data.tasks, t, today), change = toggled(t, today, inList, frog)
        const after = data.tasks.map(x => (x.id === t.id ? { ...x, ...change } : x))
        if (t.doneDay) {
          playUndo()
          // Reopened while the day already has another frog: that one stays.
          if (frog && data.tasks.some(x => x.id !== t.id && !x.doneDay && x.frog === t.frog)) change.frog = null
        } else {
          finish(from, 2, { ...data, tasks: after }, false)
          if (frog) frogRain(from)
          if (t.isProject) { cheer(from, 3); celebrate(0.2); setStack([]) }
        }
        void saveTask(t.id, change)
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
            <Windows stack={stack} close={() => setStack([])} />
            {asked && <Guard table={asked.table} id={asked.id} onClose={() => setAsked(null)} onAnyway={() => { setAsked(null); finishLink(asked) }}
              onReview={() => { setAsked(null); setStack(s => { const top = s.at(-1), rest = top?.mode === 'view' && top.id === asked.id ? s.slice(0, -1) : s; return [...rest, { mode: 'view', table: asked.table, id: asked.id, moving: true }] }) }} />}
            <Welcome />
          </AppContext>
        )}
      </main>
      <NoticeArea notice={notice} onDone={() => notify(null)} />
    </div>
  )
}
