import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { checkinFor, completeGoal, completeVision, editTask, emptyOldTrash, record, saveTask, setDeleted, setFrogs, watchData, watchFailures, type Loaded } from './db'
import { chooseFrog, daySummary, dayKey, goalState, isFrog, momentum, openUnder, ownOf, standing, toggled, withId, type Data, type Level } from './logic'
import { celebrate, cheer, frogRain, listenForTaps, playDone, playStep, playUndo } from './feedback'
import { AppContext, type App as Context, type Notice, type Sure } from './app-context'
import { Boundary } from './Boundary'
import { mustStay } from './leave'
import { desk } from './desktop'
import { installUpdate, watchUpdates } from './update'
import { keepSaved } from './vault'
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
import { Journal } from './Journal'
import { Settings } from './Settings'
import { Welcome } from './Welcome'
import { Guard, SureAsk, Windows, type Win } from './Windows'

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
const pageFromAddress = (): Page => { return PAGES.find(p => p === location.hash.slice(1)) ?? 'today' }
function usePage(): [Page, (p: Page) => void] {
  const [page, setPage] = useState(pageFromAddress), at = useRef(page)
  useEffect(() => {
    const read = () => {
      const next = pageFromAddress()
      // Going back with something unsaved: the address returns to this page, and the window asks.
      if (next !== at.current && mustStay()) return history.pushState(null, '', `#${at.current}`)
      at.current = next
      setPage(next)
      scrollTo(0, 0)
    }
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])
  return [page, p => { location.hash = p }]
}

const VIEWS: Record<Page, () => React.JSX.Element> = { today: Today, dashboard: Dashboard, projects: Projects, tasks: Tasks, calendar: Calendar, vision: Vision, goals: Goals, habits: Habits, notes: Notes, journal: Journal, settings: Settings }

/** Says what just happened, on top of whatever is open. */
function NoticeArea({ notice, onDone, update }: { notice: Notice | null; onDone: () => void; update: { text: string; does: string; run: () => void; later: () => void } | null }) {
  const [host, setHost] = useState<Element>(document.body)
  // A window makes the page behind it unreachable, so the message has to be inside of it.
  useLayoutEffect(() => { const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body; if (top !== host) setHost(top) })
  return createPortal(
    <div className="notice-area" role="status">
      {notice && <div className="notice"><span>{notice.text}</span>{notice.undo && <button onClick={() => { notice.undo!(); onDone() }}>Undo</button>}{notice.keep && !notice.busy && <button onClick={onDone}>Close</button>}</div>}
      {!notice && update && <div className="notice"><span>{update.text}</span><button onClick={update.run}>{update.does}</button><button onClick={update.later}>Later</button></div>}
    </div>, host)
}
type Asked = { table: 'goals' | 'visions'; id: string; from: Element }

export function App() {
  const today = useToday()
  usePrefs()
  const [page, go] = usePage()
  const [notice, notify] = useState<Notice | null>(null)
  const [stack, setStack] = useState<Win[]>([])
  const [asked, setAsked] = useState<Asked | null>(null), [asking, sure] = useState<Sure | null>(null)
  const [result, setResult] = useState<Loaded | null>(null), [updated, setUpdated] = useState<string | null>(null)
  const data = result?.data, unreadable = result?.unreadable ?? 0
  useEffect(() => watchData(setResult), [])
  useEffect(() => watchUpdates(setUpdated), [])
  useEffect(listenForTaps, [])
  useEffect(() => { void emptyOldTrash() }, [today])
  useEffect(() => watchFailures(outdated => notify({ keep: true, text: outdated ? 'That could not be saved, because this page is not up to date. Copy what you typed, then reload.' : 'That could not be saved. Your device may be out of space. Try again, or save a backup in Settings.' })), [])
  useEffect(() => { if (desk) keepSaved(problem => notify(problem ? { keep: true, text: problem } : { text: 'Everything is saved in your vault again.' })) }, [])
  useEffect(() => { if (desk?.updated) notify({ text: `YAGMI is now version ${desk.version}.` }) }, [])
  useEffect(() => { if (unreadable) notify({ text: `${unreadable === 1 ? 'One entry' : `${unreadable} entries`} could not be read and ${unreadable === 1 ? 'is' : 'are'} left out. Nothing was deleted. See Settings, Your data.`, keep: true }) }, [unreadable])

  useEffect(() => {
    if (!notice || notice.keep) return
    const t = setTimeout(() => notify(null), 7000)
    return () => clearTimeout(t)
  }, [notice])

  // What is deleted while it is open closes with it.
  useEffect(() => {
    if (!data) return
    const there = (w: Win) => w.mode === 'new' || (w.mode === 'journal' ? w.w.what !== 'read' || (w.w.trash ? data.entryTrash : data.entries).some(e => e.id === (w.w as { entry: string }).entry) : (w.id === 'me' ? w.table === 'visions' : data[w.table].some(x => x.id === w.id)))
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

  const habits = data?.habits, pastHabits = data?.pastHabits, checkins = data?.checkins
  const points = useMemo(() => (habits && pastHabits && checkins ? momentum([...habits, ...pastHabits], checkins, today) : []), [habits, pastHabits, checkins, today])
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
      data, unreadable, today, notify, sure, go, points,
      view: (table, id, moving = false) => setStack(s => [...s, { mode: 'view', table, id, moving }]),
      edit: (table, id) => setStack(s => [...s, { mode: 'edit', table, id }]),
      create: (kind, preset = {}) => setStack(s => [...s, { mode: 'new', kind, preset }]),
      further: id => setStack(s => [...s, { mode: 'further', table: 'goals', id }]),
      journal: (w, instead = false) => setStack(s => [...(instead === 'all' ? [] : instead ? s.slice(0, -1) : s), { mode: 'journal', w }]),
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
        const inList = !!withId(data.tasks, t.projectId)?.persistent, frog = isFrog(data.tasks, t, today), change = toggled(t, today, inList, frog)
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
      changeTask: (t, change) => editTask(t, change, today),
      removeTask(t) {
        const ids = [t.id, ...data.tasks.filter(x => x.projectId === t.id).map(x => x.id)]
        void setDeleted(ids, true)
        notify({ text: `Deleted “${t.title || 'Untitled'}”`, undo: () => void setDeleted(ids, false) })
      },
    }
  }, [data, unreadable, points, today])

  const View = VIEWS[page]
  return (
    <div className="shell" data-page={page}>
      <Menu page={page} />
      <main>
        {result && !data && <p>Your browser is blocking storage for this page, so nothing can be saved. Leave private browsing or allow site data, then reload.</p>}
        {app && (
          <AppContext value={app}>
            <Boundary key={page}><View /></Boundary>
            <Boundary key={`window ${stack.length}`} onError={() => { setStack([]); notify({ text: 'That window could not be shown. Nothing was deleted.' }) }}><Windows stack={stack} close={() => setStack([])} /></Boundary>
            {asked && <Guard table={asked.table} id={asked.id} onClose={() => setAsked(null)} onAnyway={() => { setAsked(null); finishLink(asked) }}
              onReview={() => { setAsked(null); setStack(s => { const top = s.at(-1), rest = top?.mode === 'view' && top.id === asked.id ? s.slice(0, -1) : s; return [...rest, { mode: 'view', table: asked.table, id: asked.id, moving: true }] }) }} />}
            {asking && <SureAsk ask={asking} onClose={() => sure(null)} />}
            <Welcome />
          </AppContext>
        )}
      </main>
      <NoticeArea notice={notice} onDone={() => notify(null)} update={updated === null || stack.length ? null : {
        ...(desk ? { text: `YAGMI ${updated} is ready.`, does: 'Update', run: () => { setUpdated(null); void installUpdate((text, done) => notify({ text, keep: true, busy: !done })) } } : { text: 'A new version of YAGMI is ready.', does: 'Reload', run: () => location.reload() }),
        later: () => setUpdated(null),
      }} />
    </div>
  )
}
