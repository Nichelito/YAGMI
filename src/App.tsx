import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { loadAll } from './db'
import { dayKey } from './logic'
import { Today } from './Today'
import { Progress } from './Progress'
import { Settings } from './Settings'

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

export interface Notice { text: string; undo?: () => void }
const PAGES = ['Today', 'Progress', 'Settings'] as const

export function App() {
  const today = useToday()
  const [page, setPage] = useState<(typeof PAGES)[number]>('Today')
  const [notice, notify] = useState<Notice | null>(null)
  const result = useLiveQuery(() => loadAll().then(data => ({ data }), () => ({ data: null })), [])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => notify(null), 7000)
    return () => clearTimeout(t)
  }, [notice])

  return (
    <div className="shell">
      <header className="top">
        <span className="brand">YAGMI</span>
        <nav aria-label="Pages">
          {PAGES.map(p => (
            <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>
          ))}
        </nav>
      </header>
      <main>
        {result && !result.data && (
          <p>Your browser is blocking storage for this page, so nothing can be saved. Leave private browsing or allow site data, then reload.</p>
        )}
        {result?.data && page === 'Today' && <Today data={result.data} today={today} notify={notify} />}
        {result?.data && page === 'Progress' && <Progress data={result.data} today={today} />}
        {result?.data && page === 'Settings' && <Settings areas={result.data.areas} notify={notify} />}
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
