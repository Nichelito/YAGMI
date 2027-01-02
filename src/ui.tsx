// Small shared pieces, so that every menu, date, window and field in the app looks and behaves the same.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { addDays, addMonths, COLORS, dayLetters, goalIcon, monthName, monthOf, nameDay, range, shortDate, toDate, weekOf, type Data } from './logic'
import { spotOf, useApp, type Spot } from './app-context'
import { fromHsv, paint, readHex, toHsv } from './colors'
import { useAskBeforeLeaving } from './leave'
import { setPrefs, usePrefs } from './prefs'

// ---- Floating panels ----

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

/**
 * A button that opens a panel. Pressing it again closes the panel. `apart` keeps the panel open when the row of the button
 * moves to another place meanwhile, because then it isn't part of that row.
 */
export function PopButton({ label, className = '', panel = '', button, children, apart = false, ...rest }: {
  label: string; className?: string; panel?: string; button: ReactNode; children: (close: () => void) => ReactNode; apart?: boolean; 'aria-current'?: 'page'
}) {
  const [at, setAt] = useState<Spot | null>(null)
  const wasOpen = useRef(false), self = useRef<HTMLButtonElement>(null)
  const shown = at && <Pop at={at} onClose={() => setAt(null)} className={panel} label={label}>{children(() => setAt(null))}</Pop>
  return (
    <>
      <button ref={self} type="button" className={className} aria-label={label} title={label} aria-expanded={!!at} {...rest}
        onPointerDown={() => { wasOpen.current = !!at }}
        onClick={e => { setAt(wasOpen.current ? null : spotOf(e.currentTarget)); wasOpen.current = false }}>{button}</button>
      {/* Behind an open window, nothing outside of it can be used. */}
      {shown && apart ? createPortal(shown, self.current?.closest('dialog') ?? document.body) : shown}
    </>
  )
}

export const Chevron = () => <svg className="chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg>
export interface Option { id: string; name: string; icon?: string; group?: string }
/** Moves between the buttons of a list with the arrow keys. */
export const arrowKeys = (e: KeyboardEvent<HTMLElement>) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button, a')]
  all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length].focus()
}
/** The app's own drop-down list. With `action`, `none` only names the button and isn't offered. */
export function Pick({ value, options, none, label, action = false, onPick }: { value: string | null; options: Option[]; none: string; label: string; action?: boolean; onPick: (id: string | null) => void }) {
  const chosen = options.find(o => o.id === value)
  return (
    <PopButton label={label} className={`pick ${chosen ? 'chosen' : ''}`} panel="list" button={<><span>{chosen ? `${chosen.icon ?? ''} ${chosen.name}`.trim() : none}</span><Chevron /></>}>
      {close => (
        <div onKeyDown={arrowKeys}>
          {[...(action ? [] : [{ id: '', name: none }]), ...options].map((o: Option, i, all) => (
            <div key={o.id}>
              {o.group && o.group !== all[i - 1]?.group && <p className="list-group">{o.group}</p>}
              <button type="button" aria-pressed={(chosen?.id ?? '') === o.id} data-autofocus={(chosen?.id ?? '') === o.id || undefined}
                onClick={() => { onPick(o.id || null); close() }}>{o.icon && <span aria-hidden="true">{o.icon}</span>}{o.name}</button>
            </div>
          ))}
        </div>
      )}
    </PopButton>
  )
}

/** A drop-down list to choose several from. It stays open while choosing. */
export function PickMany({ value, options, none, label, onPick }: { value: string[]; options: Option[]; none: string; label: string; onPick: (ids: string[]) => void }) {
  const names = options.filter(o => value.includes(o.id)).map(o => o.name)
  return (
    <PopButton label={label} className={`pick ${names.length ? 'chosen' : ''}`} panel="list" button={<><span>{names.join(', ') || none}</span><Chevron /></>}>
      {() => <div onKeyDown={arrowKeys}>{options.map(o => { const on = value.includes(o.id); return <button type="button" key={o.id} aria-pressed={on} onClick={() => onPick(on ? value.filter(v => v !== o.id) : [...value, o.id])}><span className="ticked" aria-hidden="true">{on ? '✓' : ''}</span>{o.icon && <span aria-hidden="true">{o.icon}</span>}{o.name}</button> })}</div>}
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
/** Several choices out of a few. */
export function Choices<T extends string | number>({ value, options, label, onPick }: { value: T[]; options: readonly (readonly [T, ReactNode])[]; label: string; onPick: (v: T[]) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, text]) => <button type="button" key={v} aria-pressed={value.includes(v)} onClick={() => onPick(value.includes(v) ? value.filter(x => x !== v) : [...value, v])}>{text}</button>)}
    </div>
  )
}
export const Check = ({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) =>
  <label className="switch"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} /><span>{children}</span></label>

export const AreaPick = ({ value, onPick, none = 'No area' }: { value: string | null; onPick: (id: string | null) => void; none?: string }) =>
  <Pick label="Area" none={none} value={value} options={useApp().data.areas} onPick={onPick} />

/** Visions and goals in one list. Values are 'v:…' and 'g:…'. */
export const linkOptions = (data: Data, except?: string): Option[] => [
  ...data.visions.filter(v => !v.doneDay || `v:${v.id}` === except).map(v => ({ id: `v:${v.id}`, name: v.name, icon: v.icon, group: 'Visions' })),
  ...data.goals.filter(g => !g.doneDay || `g:${g.id}` === except).map(g => ({ id: `g:${g.id}`, name: g.name, icon: goalIcon(g), group: 'Goals' })),
]
export const linkId = (x: { visionId: string | null; goalId: string | null }) => (x.goalId ? `g:${x.goalId}` : x.visionId ? `v:${x.visionId}` : null)
export const readLink = (id: string | null) => ({ visionId: id?.startsWith('v:') ? id.slice(2) : null, goalId: id?.startsWith('g:') ? id.slice(2) : null })

// ---- Dates ----

export function MonthPanel({ value, max, onPick }: { value: string | null; max?: string; onPick: (day: string) => void }) {
  const { today } = useApp()
  const [month, setMonth] = useState(monthOf(value ?? today))
  const from = weekOf(month)
  return (
    <>
      <div className="month-head">
        <button type="button" className="quiet" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
        <strong>{monthName(month)}</strong>
        <button type="button" className="quiet" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="month">
        {range(from, addDays(from, 6)).map(d => <span key={d} aria-hidden="true">{dayLetters(d)[0]}</span>)}
        {range(from, addDays(from, 41)).map(d => (
          <button type="button" key={d} aria-pressed={d === value} data-today={d === today} data-out={monthOf(d) !== month} disabled={!!max && d > max} aria-label={shortDate(d)} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
        ))}
      </div>
    </>
  )
}
/** A date button with a small calendar. */
export function DayPicker({ value, onPick, label, none = 'Pick a day', max }: { value: string | null; onPick: (day: string) => void; label: string; none?: string; max?: string }) {
  const { today } = useApp(), name = value && nameDay(value, today)
  return (
    <PopButton label={label} className={`pick ${value ? 'chosen' : ''}`} panel="calendar-pop" button={<span>{name ? name[0].toUpperCase() + name.slice(1) : none}</span>}>
      {close => <MonthPanel value={value} max={max} onPick={d => { onPick(d); close() }} />}
    </PopButton>
  )
}
/** ‹ Today › and a calendar to jump to any day. */
export function DayNav({ value, onPick, onStep, max, unit = 'day' }: { value: string; onPick: (day: string) => void; onStep: (by: number) => void; max?: string; unit?: string }) {
  const { today } = useApp()
  return (
    <div className="day-nav" role="group" aria-label="Choose a day">
      <button className="nav-arrow" aria-label={`Previous ${unit}`} onClick={() => onStep(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg></button>
      <button className="nav-today" onClick={() => onPick(today)}>Today</button>
      <button className="nav-arrow" aria-label={`Next ${unit}`} disabled={!!max && value >= max} onClick={() => onStep(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg></button>
      <PopButton label="Go to a day" className="nav-calendar" panel="calendar-pop"
        button={<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 2.8v4M16 2.8v4" /></svg>}>
        {close => <MonthPanel value={value} max={max} onPick={d => { onPick(d); close() }} />}
      </PopButton>
    </div>
  )
}
export const weekdayOptions = () => { const from = weekOf('2026-03-02'); return range(from, addDays(from, 6)).map(d => [toDate(d).getDay(), dayLetters(d)] as const) }

// ---- Windows ----

/**
 * A window over the page. A press outside or Escape closes it. If `value` changed since it opened, it asks first.
 */
export function Modal({ value, name, onClose, className = '', children }: { value?: unknown; name: string; onClose: () => void; className?: string; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), ask = useRef<HTMLDialogElement>(null), title = useId()
  const now = JSON.stringify(value), first = useRef(now), pressed = useRef(false)
  useLayoutEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  const check = () => { if (!ask.current!.open) ask.current!.showModal() }, unsaved = now !== first.current
  const request = () => { if (unsaved) check(); else onClose() }
  useAskBeforeLeaving(unsaved, check)
  const outside = (e: { target: EventTarget; currentTarget: EventTarget; clientX: number; clientY: number }) => {
    const r = (e.currentTarget as Element).getBoundingClientRect()
    return e.target === e.currentTarget && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  }
  return (
    <>
      <dialog ref={ref} className={className} aria-label={name} onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); request() } }}
        onPointerDown={e => { pressed.current = outside(e) }} onClick={e => { if (pressed.current && outside(e)) request(); pressed.current = false }}>
        {children(onClose)}
      </dialog>
      <dialog ref={ask} className="ask" aria-labelledby={title}>
        <h2 id={title}>Discard your changes?</h2>
        <p>You have unsaved changes to {name}. If you discard them, they will be lost.</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" autoFocus onClick={() => ask.current!.close()}>Cancel</button>
          <button type="button" className="destroy" onClick={onClose}>Discard changes</button>
        </div>
      </dialog>
    </>
  )
}

// ---- Colours ----

function ColorMaker({ start, onUse }: { start: string; onUse: (hex: string) => void }) {
  const [hsv, setHsv] = useState(() => toHsv(start))
  const hex = fromHsv(hsv), [text, setText] = useState(hex)
  const change = (c: Partial<typeof hsv>) => { const next = { ...hsv, ...c }; setHsv(next); setText(fromHsv(next)) }
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect(), f = (v: number) => Math.max(0, Math.min(1, v))
    change({ s: f((e.clientX - r.left) / r.width), v: 1 - f((e.clientY - r.top) / r.height) })
  }
  const typed = readHex(text)
  return (
    <div className="maker">
      <div className="maker-field" style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${fromHsv({ h: hsv.h, s: 1, v: 1 })})` }} onPointerDown={drag} onPointerMove={drag}>
        <i style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
      </div>
      <input type="range" className="maker-hue" aria-label="Hue" min={0} max={359} value={hsv.h} onChange={e => change({ h: Number(e.target.value) })} />
      <div className="row">
        <i className="maker-now" style={{ background: hex }} />
        <input className="text" aria-label="Colour code" value={text} maxLength={7} spellCheck={false} onChange={e => { setText(e.target.value); const h = readHex(e.target.value); if (h) setHsv(toHsv(h)) }} />
        <button type="button" className="primary" disabled={!typed} onClick={() => typed && onUse(typed)}>Use</button>
      </div>
    </div>
  )
}
/** The ready-made colours, your own ones, and a way to make another. */
export function ColorPick({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const { palette } = usePrefs(), all = [...new Set([...COLORS, ...palette, ...(value ? [value] : [])])]
  return (
    <div className="colors" role="group" aria-label="Colour">
      {all.map(c => <button type="button" key={c} aria-label={c} title={c} aria-pressed={c === value} style={paint(c)} onClick={() => onPick(c)} />)}
      <PopButton label="Make a colour" className="new-color" panel="maker-pop" button="+">
        {close => <ColorMaker start={value || COLORS[0]} onUse={hex => { if (!COLORS.includes(hex) && !palette.includes(hex)) setPrefs({ palette: [...palette, hex] }); onPick(hex); close() }} />}
      </PopButton>
    </div>
  )
}

// ---- Fields with a limit ----

/** From how many characters left on the counter shows. Very short names, such as those in the menu, get it for their last third. */
const FROM = { line: 20, text: 400 }, BRIGHT = 20
/** What is left to write: the redder, the less. Null while there is plenty. */
export function countdown(length: number, limit: number, kind: keyof typeof FROM): { left: number; red: number } | null {
  const left = Math.max(0, limit - length), from = kind === 'line' ? Math.min(FROM.line, Math.round(limit / 3)) : Math.min(FROM.text, limit)
  return left > from ? null : { left, red: left <= BRIGHT || from <= BRIGHT ? 1 : (from - left) / (from - BRIGHT) }
}
const Left = ({ value, limit, kind }: { value: string; limit: number; kind: keyof typeof FROM }) => {
  const c = countdown(value.length, limit, kind)
  return c && <small className="left" data-none={!c.left || undefined} style={{ '--red': `${Math.round(c.red * 100)}%` } as CSSProperties} title={`${count(c.left, 'character')} left`} aria-hidden="true">{c.left}</small>
}
/** Every field with a limit is one of these two, so that nobody is stopped without seeing why. */
export const LineField = ({ value, maxLength, className = '', ...rest }: ComponentProps<'input'> & { value: string; maxLength: number }) =>
  <span className="counted"><input className={`text ${className}`.trim()} value={value} maxLength={maxLength} {...rest} /><Left value={value} limit={maxLength} kind="line" /></span>
export const TextField = ({ value, maxLength, className = '', ...rest }: ComponentProps<'textarea'> & { value: string; maxLength?: number }) =>
  <span className="counted"><textarea className={`text ${className}`.trim()} value={value} maxLength={maxLength} {...rest} />{maxLength && <Left value={value} limit={maxLength} kind="text" />}</span>

// ---- Small signs ----

export const SIGNS = {
  archive: 'M4 4.5h16v4H4zM5.5 8.5v11h13v-11M10 12.5h4', trash: 'M4.5 6.5h15M9.5 6.5v-2h5v2M6.5 6.5l.9 13h9.2l.9-13M10 10.5v5.5M14 10.5v5.5', copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
  hide: 'M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6ZM12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2M4.5 19.5l15-15', back: 'M8.5 5 4.5 9l4 4M4.5 9h9.5a5 5 0 0 1 0 10H9', dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  watch: 'M12 7.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M12 11v3.2M10 3.5h4M12 3.5v4', bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4', plus: 'M12 5v14M5 12h14', close: 'M6.5 6.5l11 11M17.5 6.5l-11 11', erase: 'M9 5.5h11.5v13H9L3 12zM12 9.5l5 5M17 9.5l-5 5',
}
/** A small button with a sign. Red is only for what deletes. */
export const Sign = ({ sign, name, onClick, red = false, disabled = false }: { sign: keyof typeof SIGNS; name: string; onClick: () => void; red?: boolean; disabled?: boolean }) =>
  <button type="button" className={`sign ${red ? 'danger-quiet' : ''}`} data-sign={sign} aria-label={name} title={name} disabled={disabled} onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[sign]} /></svg></button>

export const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
export const number = (n: number) => n.toLocaleString('en', { maximumFractionDigits: 2 })
/** Reads a number typed with a comma or a point. Null if it isn't one. */
export const readNumber = (text: string) => { const n = Number(text.trim().replace(/[\s_]/g, '').replace(',', '.')); return text.trim() && Number.isFinite(n) ? n : null }

// ---- Saving ----

/** Saves what is in a window, and closes it once that worked. Until then, pressing again does nothing. */
export function useSave(close: () => void) {
  const busy = useRef(false)
  return (work: () => Promise<unknown>) => {
    if (busy.current) return
    busy.current = true
    void work().then(close, e => { busy.current = false; throw e })
  }
}
/** A field to add something by typing it and pressing Enter. If it could not be saved, the words come back. */
export function useAddLine(add: (text: string) => Promise<unknown>) {
  const [text, setText] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const typed = text.trim()
    if (!typed) return
    setText('')
    void add(typed).catch(err => { setText(now => now || typed); throw err })
  }
  return { text, setText, submit }
}
/** The closed list of what is finished. Its rows are only made once it is open, and further down as you get there. */
export function Finished<T>({ label, items, children }: { label: ReactNode; items: T[]; children: (shown: T[]) => ReactNode }) {
  const [open, setOpen] = useState(false), [n, setN] = useState(SCREENFUL), end = useRef<HTMLDivElement>(null), more = open && n < items.length
  useEffect(() => {
    if (!more) return
    const watch = new IntersectionObserver(seen => { if (seen.some(x => x.isIntersecting)) setN(k => k + SCREENFUL) }, { rootMargin: '800px' })
    watch.observe(end.current!)
    return () => watch.disconnect()
  }, [more, n])
  return <details className="completed" onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open) }}><summary>{label}</summary>{open && children(items.slice(0, n))}{more && <div ref={end} />}</details>
}
const SCREENFUL = 40
