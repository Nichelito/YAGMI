// Small shared pieces, so that every menu, date and field in the app looks and behaves the same.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { addDays, dayKey, nameDay, periodStart, range, toDate, type Area } from './logic'
import { spotOf, useApp, type Spot } from './app-context'

/** A floating panel. Closes on Escape or a press outside, and stays inside the window. */
export function Pop({ at, onClose, className = '', label, children }: { at: Spot; onClose: () => void; className?: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useLayoutEffect(() => {
    const el = ref.current!
    el.showPopover()
    const place = () => {
      const w = el.offsetWidth, h = el.offsetHeight, edge = 8
      const below = at.bottom + 6 + h <= innerHeight - edge, above = at.top - 6 - h >= edge
      el.style.left = `${Math.max(edge, Math.min(at.left, innerWidth - w - edge))}px`
      el.style.top = `${below ? at.bottom + 6 : above ? at.top - 6 - h : Math.max(edge, innerHeight - h - edge)}px`
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(el)
    const toggle = (e: Event) => { if ((e as ToggleEvent).newState === 'closed') close.current() }
    el.addEventListener('toggle', toggle)
    ;(el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus()
    return () => { watch.disconnect(); el.removeEventListener('toggle', toggle) }
  }, [at.left, at.top, at.bottom])
  return <div ref={ref} popover="auto" className={`pop ${className}`} role="dialog" aria-label={label} tabIndex={-1}>{children}</div>
}

/** A button that opens a panel. Pressing it again closes the panel. */
export function PopButton({ label, className = '', panel = '', button, children }: {
  label: string; className?: string; panel?: string; button: ReactNode; children: (close: () => void) => ReactNode
}) {
  const [at, setAt] = useState<Spot | null>(null)
  const wasOpen = useRef(false)
  return (
    <>
      <button type="button" className={className} aria-label={label} title={label} aria-expanded={!!at}
        onPointerDown={() => { wasOpen.current = !!at }}
        onClick={e => { setAt(wasOpen.current ? null : spotOf(e.currentTarget)); wasOpen.current = false }}>{button}</button>
      {at && <Pop at={at} onClose={() => setAt(null)} className={panel} label={label}>{children(() => setAt(null))}</Pop>}
    </>
  )
}

export interface Option { id: string; name: string; icon?: string }
/** The app's own drop-down list. */
export function Pick({ value, options, none, label, onPick }: { value: string | null; options: Option[]; none: string; label: string; onPick: (id: string | null) => void }) {
  const chosen = options.find(o => o.id === value)
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const all = [...e.currentTarget.querySelectorAll('button')]
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length].focus()
  }
  return (
    <PopButton label={label} className={`pick ${chosen ? 'chosen' : ''}`} panel="list"
      button={<><span>{chosen ? `${chosen.icon ?? ''} ${chosen.name}`.trim() : none}</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg></>}>
      {close => (
        <div onKeyDown={keys}>
          {[{ id: '', name: none }, ...options].map((o: Option) => (
            <button type="button" key={o.id} aria-pressed={(value ?? '') === o.id} data-autofocus={(chosen?.id ?? '') === o.id || undefined}
              onClick={() => { onPick(o.id || null); close() }}>{o.icon && <span aria-hidden="true">{o.icon}</span>}{o.name}</button>
          ))}
        </div>
      )}
    </PopButton>
  )
}

/** One choice out of a few, all visible. */
export function Choice<T extends string | number>({ value, options, label, onPick }: { value: T; options: readonly (readonly [T, ReactNode])[]; label: string; onPick: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
    </div>
  )
}
export const AreaChoice = ({ areas, value, onPick }: { areas: Area[]; value: string | null; onPick: (id: string | null) => void }) =>
  <Choice label="Area" value={value ?? ''} onPick={v => onPick(v || null)} options={[...areas.map(a => [a.id, `${a.icon} ${a.name}`] as const), ['', 'No area'] as const]} />

export const monthName = (day: string) => toDate(day).toLocaleDateString('en', { month: 'long', year: 'numeric' })
/** A date button with a small calendar. */
export function DayPicker({ value, onPick, label, none = 'Pick a day', max }: { value: string | null; onPick: (day: string) => void; label: string; none?: string; max?: string }) {
  const { today } = useApp()
  const [month, setMonth] = useState(`${(value ?? today).slice(0, 7)}-01`)
  useEffect(() => setMonth(`${(value ?? today).slice(0, 7)}-01`), [value, today])
  const shift = (n: number) => { const d = toDate(month); setMonth(dayKey(new Date(d.getFullYear(), d.getMonth() + n, 1))) }
  const from = periodStart('week', month)
  const name = value && nameDay(value, today)
  return (
    <PopButton label={label} className={`pick ${value ? 'chosen' : ''}`} panel="calendar-pop" button={<span>{name ? name[0].toUpperCase() + name.slice(1) : none}</span>}>
      {close => (
        <>
          <div className="month-head">
            <button type="button" className="quiet" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
            <strong>{monthName(month)}</strong>
            <button type="button" className="quiet" aria-label="Next month" onClick={() => shift(1)}>›</button>
          </div>
          <div className="month">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} aria-hidden="true">{d}</span>)}
            {range(from, addDays(from, 41)).map(d => (
              <button type="button" key={d} aria-pressed={d === value} data-today={d === today} data-out={d.slice(0, 7) !== month.slice(0, 7)} disabled={!!max && d > max}
                aria-label={toDate(d).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}
                onClick={() => { onPick(d); close() }}>{Number(d.slice(8))}</button>
            ))}
          </div>
        </>
      )}
    </PopButton>
  )
}

export const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
export const number = (n: number) => n.toLocaleString('en', { maximumFractionDigits: 2 })
/** Reads a number typed with a comma or a point. Null if it isn't one. */
export const readNumber = (text: string) => { const n = Number(text.trim().replace(/[\s_]/g, '').replace(',', '.')); return text.trim() && Number.isFinite(n) ? n : null }
