import { useLayoutEffect } from 'react'
import { getPrefs, setPrefs, usePrefs, type MenuItem, type Page } from './prefs'
import { arrowKeys, Chevron, PopButton } from './ui'

const NAMES: Record<MenuItem, string> = {
  today: 'Today', dashboard: 'Dashboard', activity: 'Activity', structure: 'Structure', projects: 'Projects', tasks: 'Tasks', calendar: 'Calendar', vision: 'Vision', goals: 'Goals', habits: 'Habits', settings: 'Settings',
}
export const standardName = (m: MenuItem) => NAMES[m]
export const menuName = (m: MenuItem) => getPrefs().menu.names[m]?.trim() || NAMES[m]

export function Menu({ page }: { page: Page }) {
  const { menu, theme } = usePrefs()
  const shown = <T extends MenuItem>(list: T[]) => list.filter(m => !menu.hidden.includes(m))
  useLayoutEffect(() => { document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [page])
  const link = (p: Page, close?: () => void) => <a key={p} href={`#${p}`} aria-current={p === page ? 'page' : undefined} onClick={close}>{menuName(p)}</a>
  return (
    <header className="top">
      <a className="brand" href="#today">YAGMI</a>
      <nav aria-label="Pages">
        {shown(menu.top).map(m => {
          if (m !== 'activity' && m !== 'structure') return link(m)
          const pages = shown(menu[m]), here = pages.find(p => p === page)
          return pages.length > 0 && (
            <PopButton key={m} label={menuName(m)} className="nav-group" panel="list menu-list" aria-current={here ? 'page' : undefined} button={<>{here ? <><span className="nav-in">{menuName(m)}</span> {menuName(here)}</> : menuName(m)}<Chevron /></>}>
              {close => <div onKeyDown={arrowKeys}>{pages.map(p => link(p, close))}</div>}
            </PopButton>
          )
        })}
      </nav>
      <div className="top-tools">
        <button className="tool" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={() => setPrefs({ theme: theme === 'dark' ? 'light' : 'dark' })}>
          {theme === 'dark'
            ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></svg>
            : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2Z" /></svg>}
        </button>
        <a className="tool" href="#settings" aria-label={menuName('settings')} title={menuName('settings')} aria-current={page === 'settings' ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></svg>
        </a>
      </div>
    </header>
  )
}
