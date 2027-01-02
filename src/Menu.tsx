import { useLayoutEffect, type ReactNode } from 'react'
import { getPrefs, setPrefs, usePrefs, type Page } from './prefs'
import { arrowKeys, Chevron, PopButton } from './ui'

const NAMES: Record<Page, string> = { today: 'Today', dashboard: 'Dashboard', projects: 'Projects', tasks: 'Tasks', calendar: 'Calendar', vision: 'Vision', goals: 'Goals', habits: 'Habits', notes: 'Notes', journal: 'Journal', timers: 'Timers', settings: 'Settings' }
export const standardName = (p: Page) => NAMES[p]
export const menuName = (p: Page) => getPrefs().menu.names[p]?.trim() || NAMES[p]

/** `before` comes in front of the buttons on the right. */
export function Menu({ page, before }: { page: Page; before?: ReactNode }) {
  const { menu, theme } = usePrefs()
  useLayoutEffect(() => { document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [page])
  const link = (p: Page, close?: () => void) => !menu.hidden.includes(p) && <a key={p} href={`#${p}`} aria-current={p === page ? 'page' : undefined} onClick={close}>{menuName(p)}</a>
  return (
    <header className="top">
      <a className="brand" href="#today">YAGMI</a>
      <nav aria-label="Pages">
        {menu.items.map(m => {
          if (typeof m === 'string') return link(m)
          const pages = m.pages.filter(p => !menu.hidden.includes(p)), here = pages.find(p => p === page), name = m.name.trim() || 'Group'
          return pages.length > 0 && (
            <PopButton key={m.id} label={name} className="nav-group" panel="list menu-list" aria-current={here ? 'page' : undefined} button={<>{here ? <><span className="nav-in">{name}</span> {menuName(here)}</> : name}<Chevron /></>}>
              {close => <div onKeyDown={arrowKeys}>{pages.map(p => link(p, close))}</div>}
            </PopButton>
          )
        })}
      </nav>
      <div className="top-tools">
        {before}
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
