import { useEffect, useRef, useState, type FormEvent } from 'react'
import { closestCenter, DndContext } from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { archiveEntry, deleteTemplate, eraseEntries, freshEntry, newTemplateId, resetTemplate, restoreEntry, saveEntry, saveTemplate, trashEntry } from './db'
import { playDone, playEvening, tap } from './feedback'
import { arranged, canComplete, copyOf, entryFor, EVENING, FIXED, isBlank, isComplete, longDate, nameDay, NEW_ICON, openFields, type Entry, type Field, type Question, type Template } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { setPrefs, usePrefs } from './prefs'
import { useDrag, usePress } from './press'
import { RichText } from './RichText'
import { Check, Choice, ColorPick, count, Modal, MonthPanel, PopButton, Sign, useSave } from './ui'

/** `entry` is how it was saved a moment ago. `evening` came from the Today page: what is left of the evening's three follows. */
export type JournalWin = { what: 'pick' } | { what: 'start'; template: string } | { what: 'write'; template: string; day: string; evening?: boolean; step?: number; entry?: Entry } | { what: 'read'; entry: string; trash?: boolean } | { what: 'new' } | { what: 'template'; id: string | null; from?: string } | { what: 'offer'; day: string }

const when = (day: string, today: string) => { const n = nameDay(day, today); return n[0].toUpperCase() + n.slice(1) }
/** A question can start with a line of its own, such as "WINS". */
function Asked({ q, n }: { q: Question; n?: number }) {
  const at = q.text.indexOf('\n')
  return <h3 className="asked">{n !== undefined && <span className="asked-number">{n}</span>}<span>{at > 0 && <small>{q.text.slice(0, at)}</small>}{q.text.slice(at + 1)}</span></h3>
}
const Deeper = ({ text }: { text: string }) => <details className="deeper"><summary>🔍 Go deeper</summary><RichText text={text} /></details>

/** What can be done with an entry, here and in the list. */
export function useEntryActions(e: Entry) {
  const { today, notify, sure } = useApp(), what = `${e.name}, ${nameDay(e.day, today)}`
  const restore = () => restoreEntry(e).then(ok => { if (!ok) notify({ text: `${when(e.day, today)} has a newer ${e.name} entry. Nothing was changed. To get this one back, first move the other one to the trash.`, keep: true }); return ok })
  return {
    archive: () => { void archiveEntry(e.id, !e.archived); notify({ text: `${e.archived ? 'Put back' : 'Archived'} ${what}`, undo: () => void archiveEntry(e.id, e.archived) }) },
    trash: () => { void trashEntry(e.id); notify({ text: `Moved to the trash: ${what}`, undo: () => void restore() }) },
    restore: () => void restore().then(ok => { if (ok) notify({ text: `Restored ${what}`, undo: () => void trashEntry(e.id) }) }),
    erase: () => sure({ title: 'Delete this entry for good?', text: `${e.name} of ${longDate(e.day)} will be gone. There is no way to get it back.`, yes: 'Delete for good', run: () => { void eraseEntries([e]); notify({ text: `${what} is gone for good` }) } }),
  }
}
/** What can be done with a template. */
function useTypeActions(t: Template) {
  const { data, journal, notify, sure } = useApp()
  return {
    fixed: FIXED.includes(t.id),
    edit: () => journal({ what: 'template', id: t.id }),
    copy: () => journal({ what: 'template', id: null, from: t.id }),
    hide: () => { void saveTemplate({ ...t, hidden: true }); notify({ text: `“${t.name}” is hidden`, undo: () => void saveTemplate(t) }) },
    remove(then?: () => void) {
      const n = [...data.entries, ...data.entryTrash].filter(e => e.templateId === t.id).length
      sure({ title: `Delete “${t.name}” for good?`, text: `The template will be gone. There is no way to get it back. ${n ? `What you wrote with it is kept (${count(n, 'entry').replace('entrys', 'entries')}). ` : ''}If you only want it off this list, hide it instead.`, yes: 'Delete for good', run: () => { void deleteTemplate(t); then?.(); notify({ text: `“${t.name}” is gone for good` }) } })
    },
  }
}

// ---- A new entry ----

function TypeCard({ t, onOpen }: { t: Template; onOpen: () => void }) {
  const a = useTypeActions(t), press = usePress(onOpen, a.edit), { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: t.id })
  return (
    <li ref={setNodeRef} {...listeners} className="type-card" data-moving={isDragging} style={{ ...paint(t.color), transform: CSS.Translate.toString(transform), transition }}>
      <button className="type-open" {...press}><span className="type-icon">{t.icon}</span><span><strong>{t.name}</strong>{t.subtitle && <small>{t.subtitle}</small>}</span></button>
      <span className="signs"><Sign sign="dots" name={`Edit ${t.name}`} onClick={a.edit} /><Sign sign="copy" name={`Duplicate ${t.name}`} onClick={a.copy} /><Sign sign="hide" name={`Hide ${t.name}`} onClick={a.hide} /><Sign sign="trash" name={a.fixed ? `${t.name} can only be hidden` : `Delete ${t.name}`} red disabled={a.fixed} onClick={() => a.remove()} /></span>
    </li>
  )
}
/** The types, in an order of one's own. Each part keeps its own ones. */
function Types({ list }: { list: Template[] }) {
  const { data, journal } = useApp(), { types } = usePrefs(), sensors = useDrag()
  const move = (from: string, to: string) => { const ids = arranged(data.templates, types).map(t => t.id); setPrefs({ types: arrayMove(ids, ids.indexOf(from), ids.indexOf(to)) }) }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => { if (over && over.id !== active.id) move(String(active.id), String(over.id)) }}>
      <SortableContext items={list} strategy={rectSortingStrategy}><ul className="type-cards">{list.map(t => <TypeCard key={t.id} t={t} onOpen={() => journal({ what: 'start', template: t.id })} />)}</ul></SortableContext>
    </DndContext>
  )
}
function TypePicker() {
  const { data, back, journal, notify } = useApp(), { types } = usePrefs(), all = arranged(data.templates, types), hidden = all.filter(t => t.hidden), shown = all.filter(t => !t.hidden), fixed = shown.filter(t => FIXED.includes(t.id)), free = shown.filter(t => !FIXED.includes(t.id))
  const show = (t: Template) => { void saveTemplate({ ...t, hidden: false }); notify({ text: `“${t.name}” is back`, undo: () => void saveTemplate(t) }) }
  return (
    <Modal name="new entry" onClose={back} className="view-window">
      {close => (
        <>
          <h2>What do you want to write?</h2>
          {fixed.length > 0 && <Types list={fixed} />}
          {fixed.length > 0 && free.length > 0 && <hr className="type-line" />}
          {free.length > 0 && <Types list={free} />}
          {!shown.length && <p className="hint">Every type is hidden.</p>}
          <div className="type-more">
            <button className="secondary" onClick={() => journal({ what: 'new' })}>+ Create new Template</button>
            {hidden.length > 0 && <PopButton label="Hidden types" className="quiet" panel="list" button={`Show a hidden one (${hidden.length})`}>{shut => hidden.map(t => <button key={t.id} onClick={() => { show(t); shut() }}>{t.icon} {t.name}</button>)}</PopButton>}
            <button className="secondary last" onClick={close}>Cancel</button>
          </div>
        </>
      )}
    </Modal>
  )
}
/** What a kind of entry is about, and which day it is for. */
function Start({ template: t }: { template: Template }) {
  const { data, today, back, journal } = useApp(), [day, setDay] = useState(today), [taken, setTaken] = useState<Entry | null>(null)
  const start = () => { const there = entryFor(data, t.id, day); if (there) setTaken(there); else journal({ what: 'write', template: t.id, day }, 'all') }
  return (
    <Modal name={t.name} onClose={back} className="form-window">
      {close => taken ? (
        <>
          <h2>{taken.icon} There is already one</h2>
          <p>{when(day, today)} has a {t.name} entry{isComplete(taken) ? '' : ', still incomplete'}{taken.archived ? ', in the archive' : ''}. There is one of each type per day.</p>
          <div className="dialog-actions"><button className="secondary" onClick={() => setTaken(null)}>Cancel</button><button className="primary" autoFocus onClick={() => journal(isComplete(taken) ? { what: 'read', entry: taken.id } : { what: 'write', template: taken.templateId, day }, 'all')}>Open it</button></div>
        </>
      ) : (
        <>
          <h2>{t.icon} {t.name}</h2>
          {t.subtitle && <p className="hint">{t.subtitle}</p>}
          {t.description && <RichText text={t.description} className="intro" />}
          <div className="row start-day"><span className="row-name">Date</span><span>{day === today ? `Today, ${longDate(day)}` : longDate(day)}</span>
            <PopButton label="Change the date" className="quiet" panel="calendar-pop" button="Change">{shut => <MonthPanel value={day} max={today} onPick={d => { setDay(d); shut() }} />}</PopButton></div>
          <div className="dialog-actions"><button className="secondary" onClick={close}>Cancel</button><button className="primary" autoFocus onClick={start}>Start</button></div>
        </>
      )}
    </Modal>
  )
}

// ---- Writing ----

function NumberField({ field: f, value, onChange }: { field: Field; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const few = f.max - f.min <= 10, all = few ? Array.from({ length: f.max - f.min + 1 }, (_, i) => f.min + i) : []
  if (few) return <div className="scale" role="group" aria-label={f.label || 'Your number'}>{all.map(n => <button type="button" key={n} aria-pressed={n === value} onClick={() => onChange(n === value && !f.required ? undefined : n)}>{n}</button>)}</div>
  return <div className="row"><input className="text amount" type="number" aria-label={f.label || 'Your number'} min={f.min} max={f.max} value={value ?? ''} onChange={e => { const n = e.target.valueAsNumber; onChange(Number.isFinite(n) ? n : undefined) }} onBlur={() => { if (value !== undefined) onChange(Math.max(f.min, Math.min(f.max, value))) }} /><span className="hint">from {f.min} to {f.max}</span></div>
}
function Answer({ field: f, entry: e, first, onChange }: { field: Field; entry: Entry; first: boolean; onChange: (v: string | number | undefined) => void }) {
  const v = e.answers[f.id], text = typeof v === 'string' ? v : '', Tag = f.kind === 'number' ? 'div' : 'label', must = f.required && <b className="must" title="Mandatory">*</b>
  return (
    <Tag className="answer">{f.label && <span className="answer-name">{f.label}</span>}
      {f.kind === 'number' ? <span className="box number"><NumberField field={f} value={typeof v === 'number' ? v : undefined} onChange={onChange} />{must}</span> : (
        <span className="box"><textarea className={`text ${f.limit ? 'short' : ''}`} data-first={first || undefined} aria-label={f.label || 'Your answer'} aria-required={f.required} rows={f.limit ? 2 : 5} maxLength={f.limit ?? undefined} value={text} onChange={ev => onChange(ev.target.value)} />{must}</span>
      )}
      {f.limit && text.length > f.limit - 40 && <small className="left">{f.limit - text.length} left</small>}
    </Tag>
  )
}
/** Questions one after the other. Everything is saved while you write, so closing the window never loses a word. */
function Write({ w }: { w: Extract<JournalWin, { what: 'write' }> }) {
  const { data, today, back, journal, notify } = useApp(), { evening: asks } = usePrefs()
  const [e, setE] = useState(() => w.entry ?? entryFor(data, w.template, w.day) ?? freshEntry(data.templates.find(t => t.id === w.template)!, w.day, data))
  const [step, setStep] = useState(w.step ?? 0), [was] = useState(() => (isComplete(e) ? e : null)), body = useRef<HTMLDivElement>(null)
  const now = useRef(e), saved = useRef(w.entry ?? entryFor(data, w.template, w.day) ?? null), waiting = useRef<number | undefined>(undefined), gone = useRef(false)
  const flush = () => {
    clearTimeout(waiting.current)
    const x = now.current, before = saved.current
    if (gone.current || x === before) return
    if (isBlank(x) && !x.done && !before) return
    saved.current = x
    void saveEntry(x).catch(err => { if (saved.current === x) saved.current = before; throw err })
  }
  useEffect(() => {
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
      flush()
      // Started, but nothing in it: as if it never was.
      if (!gone.current && saved.current && isBlank(now.current) && !now.current.done) void eraseEntries([now.current])
    }
  }, [])
  const put = (c: Partial<Entry>) => { const next = { ...now.current, ...c }; now.current = next; setE(next); clearTimeout(waiting.current); waiting.current = window.setTimeout(flush, 350) }
  const answer = (f: Field) => (v: string | number | undefined) => { const { [f.id]: _, ...rest } = now.current.answers; put({ answers: v === undefined || v === '' ? rest : { ...rest, [f.id]: v } }) }
  useEffect(() => { body.current!.scrollTop = 0; body.current!.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }) }, [step])
  const q = e.questions[step], last = step === e.questions.length - 1, ready = canComplete(e), missing = e.questions.flatMap((x, i) => (openFields(x, e).length ? [i + 1] : []))
  const complete = () => {
    if (!canComplete(now.current)) return
    const x = { ...now.current, done: true }, evening = EVENING.includes(x.templateId)
    put(x)
    flush()
    if (!was) {
      // Counts what the evening has, this one included.
      if (evening) { const n = EVENING.filter(t => t === x.templateId || written(data, t, x.day)).length; setTimeout(() => playEvening(n, x.icon), 40) }
      else playDone(3, 3)
    }
    const left = w.evening && asks.some(t => t !== x.templateId && !written(data, t, x.day))
    if (left) journal({ what: 'offer', day: x.day }, true)
    else { back(); if (!was) notify({ text: `${x.name} is complete` }) }
  }
  const there = data.entries.find(x => x.id === e.id), act = useEntryActions(e), leave = (what: () => void) => { flush(); gone.current = true; what(); back() }
  const forward = () => (last ? complete() : setStep(step + 1))
  return (
    <Modal name={e.name} onClose={back} className="view-window write-window">
      {close => (
        <form onSubmit={ev => { ev.preventDefault(); forward() }} onKeyDown={ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); forward() } }}>
          <div className="write-head"><h2>{e.icon} {e.name}</h2><span className="hint">{when(e.day, today)}</span>{there && <span className="signs"><Sign sign={there.archived ? 'back' : 'archive'} name={there.archived ? 'Put back' : 'Archive'} onClick={() => leave(act.archive)} /></span>}</div>
          {e.questions.length > 1 && <ol className="stepper" aria-label="Questions">{e.questions.map((x, i) => <li key={x.id} data-filled={x.fields.some(f => e.answers[f.id] !== undefined) && !openFields(x, e).length}><button type="button" aria-label={`Question ${i + 1}`} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>{i + 1}</button></li>)}</ol>}
          <div ref={body} className="write-body">
            <Asked q={q} />
            {q.hint && <RichText text={q.hint} className="hint" />}
            {q.more && <Deeper key={q.id} text={q.more} />}
            {q.fields.map((f, i) => <Answer key={f.id} field={f} entry={e} first={i === q.fields.findIndex(x => x.kind === 'text')} onChange={answer(f)} />)}
          </div>
          {last && !ready && <p className="hint write-missing">{e.questions.length > 1 ? <>To complete it, answer question {missing.map((n, i) => <span key={n}>{i > 0 && (i === missing.length - 1 ? ' and ' : ', ')}<button type="button" className="as-link" onClick={() => setStep(n - 1)}>{n}</button></span>)}.</> : q.fields.filter(f => f.required).length === 1 && q.fields.length > 1 ? (q.fields[0].kind === 'number' ? 'Choose one to complete it.' : 'Fill in at least the first field to complete it.') : 'Fill it in to complete it.'}</p>}
          <div className="dialog-actions">
            {there && <button type="button" className="danger" onClick={() => leave(act.trash)}>Delete</button>}
            {(!was || !ready) && <button type="button" className="quiet" onClick={close}>Save for later</button>}
            {step > 0 && <button type="button" className="secondary" onClick={() => setStep(step - 1)}>Previous</button>}
            {was && !last && <button type="button" className="secondary" onClick={complete} disabled={!ready}>Done</button>}
            {last ? <button className="primary" disabled={!ready}>{was ? 'Done' : 'Complete'}</button> : <button className="primary">Next</button>}
          </div>
        </form>
      )}
    </Modal>
  )
}
const written = (data: Parameters<typeof entryFor>[0], t: string, day: string) => { const e = entryFor(data, t, day); return !!e && isComplete(e) }
/** After one of the evening's entries: what is left of the three. */
function Offer({ day }: { day: string }) {
  const { data, back, journal } = useApp(), { evening: asks } = usePrefs(), left = asks.filter(t => !written(data, t, day)).map(id => data.templates.find(t => t.id === id)!)
  return (
    <Modal name="what is next" onClose={back} className="offer-window">
      {close => (
        <>
          <h2>{left.length > 1 ? 'Nice. While you’re at it?' : 'One more and the evening is complete'}</h2>
          <div className="offers">{left.map(t => <button key={t.id} className="offer" style={paint(t.color)} onClick={() => journal({ what: 'write', template: t.id, day, evening: true }, true)}><span>{t.icon}</span>{t.name}</button>)}</div>
          <div className="dialog-actions"><button className="secondary" onClick={close}>Not now</button></div>
        </>
      )}
    </Modal>
  )
}

// ---- Reading ----

function Read({ entry: e }: { entry: Entry }) {
  const { today, back, journal } = useApp(), act = useEntryActions(e), trashed = e.trashed !== null, edit = (step = 0) => journal({ what: 'write', template: e.templateId, day: e.day, step })
  const shown = (f: Field) => { const v = e.answers[f.id]; return v === undefined ? null : f.kind === 'number' ? <p key={f.id} className="given number"><b>{v}</b><small>/ {f.max}</small></p> : <p key={f.id} className="given">{f.label && <small>{f.label}</small>}{v}</p> }
  return (
    <Modal name={e.name} onClose={back} className="view-window">
      {close => (
        <>
          <div className="write-head"><h2>{e.icon} {e.name}</h2><span className="hint">{longDate(e.day)}{e.day === today ? ' (today)' : ''}</span>{!isComplete(e) && <span className="tag incomplete">Incomplete</span>}{e.archived && !trashed && <span className="tag">Archive</span>}{trashed && <span className="tag">Trash</span>}</div>
          {e.questions.map((q, i) => {
            const all = q.fields.map(shown).filter(Boolean)
            return <section key={q.id} className="read-part"><Asked q={q} n={e.questions.length > 1 ? i + 1 : undefined} />{q.hint && <RichText text={q.hint} className="hint" />}{q.more && <Deeper text={q.more} />}{all.length ? all : <button className="given nothing" disabled={trashed} onClick={() => edit(i)}>Nothing written</button>}</section>
          })}
          <div className="dialog-actions">{trashed && <button className="danger" onClick={act.erase}>Delete for good</button>}<button className="secondary" onClick={close}>Close</button>
            {trashed ? <button className="primary" autoFocus onClick={act.restore}>Restore</button> : <button className="primary" autoFocus onClick={() => edit()}>{isComplete(e) ? 'Edit' : 'Continue'}</button>}</div>
        </>
      )}
    </Modal>
  )
}

// ---- Templates ----

const key = () => Math.random().toString(36).slice(2, 8)
const blankField = (): Field => ({ id: `f${key()}`, kind: 'text', label: '', required: true, min: 1, max: 10, limit: null })
const blankQuestion = (): Question => ({ id: `q${key()}`, text: '', hint: '', more: '', fields: [blankField()] })
function FieldRow({ field: f, only, onChange, onRemove }: { field: Field; only: boolean; onChange: (c: Partial<Field>) => void; onRemove: () => void }) {
  const num = (k: 'min' | 'max') => <input className="text amount" type="number" aria-label={k === 'min' ? 'Lowest' : 'Highest'} value={f[k]} onChange={e => { const n = e.target.valueAsNumber; if (Number.isFinite(n)) onChange({ [k]: Math.round(n) }) }} />
  return (
    <div className="field-row">
      <Choice label="Kind of answer" value={f.kind} options={[['text', 'Text'], ['number', 'Number']]} onPick={kind => onChange({ kind })} />
      <input className="text" aria-label="Name of this field" placeholder="Name (optional)" maxLength={60} value={f.label} onChange={e => onChange({ label: e.target.value })} />
      {f.kind === 'number' && <span className="row range">{num('min')} to {num('max')}</span>}
      <Check on={f.required} onChange={required => onChange({ required })}>Mandatory</Check>
      {!only && <button type="button" className="mini danger-quiet" aria-label="Remove this field" title="Remove this field" onClick={onRemove}>✕</button>}
    </div>
  )
}
function QuestionPart({ q, n, of, onChange, onMove, onRemove }: { q: Question; n: number; of: number; onChange: (c: Partial<Question>) => void; onMove: (by: number) => void; onRemove: () => void }) {
  const [deeper] = useState(!!q.more)
  return (
    <section className="question-part">
      <div className="row question-head"><h3>Question {of > 1 ? n + 1 : ''}</h3>{of > 1 && <span className="row"><button type="button" className="mini" aria-label="Move up" title="Move up" disabled={!n} onClick={() => onMove(-1)}>↑</button><button type="button" className="mini" aria-label="Move down" title="Move down" disabled={n === of - 1} onClick={() => onMove(1)}>↓</button><button type="button" className="mini danger-quiet" aria-label={`Remove question ${n + 1}`} title="Remove this question" onClick={onRemove}>✕</button></span>}</div>
      <textarea className="text" rows={1} aria-label={`Question ${n + 1}`} placeholder="What do you want to ask?" value={q.text} maxLength={400} onChange={e => onChange({ text: e.target.value })} />
      <textarea className="text small" rows={2} aria-label="Instruction" placeholder="A description or an instruction (optional)" value={q.hint} onChange={e => onChange({ hint: e.target.value })} />
      {deeper && <textarea className="text small" rows={3} aria-label="Go deeper" placeholder="Go deeper: folded away until it is opened (optional)" value={q.more} onChange={e => onChange({ more: e.target.value })} />}
      {q.fields.map(f => <FieldRow key={f.id} field={f} only={q.fields.length === 1} onChange={c => onChange({ fields: q.fields.map(x => (x.id === f.id ? { ...x, ...c } : x)) })} onRemove={() => onChange({ fields: q.fields.filter(x => x.id !== f.id) })} />)}
      <button type="button" className="quiet add" onClick={() => onChange({ fields: [...q.fields, blankField()] })}>+ Add a field</button>
    </section>
  )
}
/** A new template: empty, or as a copy of another. */
function NewTemplate() {
  const { data, back, journal } = useApp(), { types } = usePrefs(), [copying, setCopying] = useState(false)
  return (
    <Modal name="new template" onClose={back} className="offer-window">
      {close => (
        <>
          <h2>{copying ? 'Which one do you want to duplicate?' : 'How do you want to start?'}</h2>
          {copying ? <ul className="list copy-list">{arranged(data.templates, types).map(t => <li key={t.id}><button onClick={() => journal({ what: 'template', id: null, from: t.id }, true)}>{t.icon} {t.name}</button></li>)}</ul>
            : <div className="offers"><button className="offer" autoFocus onClick={() => journal({ what: 'template', id: null }, true)}><span>{NEW_ICON}</span>From scratch</button><button className="offer" onClick={() => setCopying(true)}><span>📑</span>Duplicate</button></div>}
          <div className="dialog-actions"><button className="secondary" onClick={close}>Cancel</button></div>
        </>
      )}
    </Modal>
  )
}
function TemplateForm({ template: old, from }: { template: Template | null; from?: Template }) {
  const { data, back, notify } = useApp(), fixed = !!old && FIXED.includes(old.id), builtIn = !!old && old.createdAt === 0
  const [t, setT] = useState<Template>(() => old ?? (from ? copyOf(from, newTemplateId(), Date.now()) : { id: newTemplateId(), name: '', subtitle: '', description: '', icon: NEW_ICON, color: '#2f5bea', order: Math.max(0, ...data.templates.map(x => x.order)) + 1, hidden: false, createdAt: Date.now(), updatedAt: 0, deleted: false, questions: [blankQuestion()] }))
  const [problem, setProblem] = useState(''), saving = useSave(back), put = (c: Partial<Template>) => { setT(x => ({ ...x, ...c })); setProblem('') }, ask = (questions: Question[]) => put({ questions })
  const save = (e: FormEvent) => {
    e.preventDefault()
    const name = t.name.trim()
    if (!name) return setProblem('Give it a title.')
    if (data.templates.some(x => x.id !== t.id && x.name.trim().toLowerCase() === name.toLowerCase())) return setProblem('There is already a template with this title.')
    if (t.questions.some(q => !q.text.trim())) return setProblem('Write every question, or remove the empty ones.')
    if (t.questions.some(q => q.fields.some(f => f.kind === 'number' && f.max <= f.min))) return setProblem('The highest number has to be above the lowest.')
    saving(() => saveTemplate({ ...t, name, subtitle: t.subtitle.trim(), description: t.description.trim(), questions: t.questions.map(q => ({ ...q, text: q.text.trim(), hint: q.hint.trim(), more: q.more.trim(), fields: q.fields.map(f => ({ ...f, label: f.label.trim() })) })) }))
  }
  const act = useTypeActions(old ?? t), same = t === old
  return (
    <Modal value={t} name={t.name.trim() || 'this template'} onClose={back} className="form-window wide-dialog">
      {close => (
        <form onSubmit={save}>
          <h2>{old ? (fixed ? old.name : 'Edit template') : from ? `A copy of ${from.name}` : 'New template'}</h2>
          {fixed ? <><p className="hint">YAGMI builds on this one, so its questions stay as they are. The emoji and the colour are yours to choose.</p><div className="row"><EmojiPicker value={t.icon} onPick={icon => put({ icon })} label="Emoji" /></div></> : (
            <>
              <div className="name-row"><EmojiPicker value={t.icon} onPick={icon => put({ icon })} label="Emoji" /><label className="field">Title<input className="text" autoFocus={!old} value={t.name} maxLength={40} placeholder="Morning pages" onChange={e => put({ name: e.target.value })} /></label></div>
              <label className="field">Subtitle (optional)<input className="text" value={t.subtitle} maxLength={60} onChange={e => put({ subtitle: e.target.value })} /></label>
              <label className="field">Description (optional)<textarea className="text" rows={2} value={t.description} placeholder="What it is for. Shown before you start." onChange={e => put({ description: e.target.value })} /></label>
            </>
          )}
          <div><p className="field-name">Colour</p><ColorPick value={t.color} onPick={color => put({ color })} /></div>
          {!fixed && (
            <>
              {t.questions.map((q, i) => <QuestionPart key={q.id} q={q} n={i} of={t.questions.length} onChange={c => ask(t.questions.map(x => (x.id === q.id ? { ...x, ...c } : x)))} onRemove={() => ask(t.questions.filter(x => x.id !== q.id))} onMove={by => { const all = [...t.questions], [x] = all.splice(i, 1); all.splice(i + by, 0, x); ask(all) }} />)}
              <button type="button" className="secondary add-question" onClick={() => { tap('create'); ask([...t.questions, blankQuestion()]) }}>+ Add a question</button>
              <p className="hint">**Bold**, _italic_ and lines that start with “- ” work in descriptions and instructions.{old ? ' Entries you already wrote keep the questions they had.' : ''}</p>
            </>
          )}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <div className="dialog-actions">
            {old && !fixed && <button type="button" className="danger" onClick={() => act.remove(back)}>Delete</button>}
            {old && same && <><button type="button" className="quiet only-touch" onClick={act.copy}>Duplicate</button>{!old.hidden && <button type="button" className="quiet only-touch" onClick={() => { act.hide(); back() }}>Hide</button>}</>}
            {builtIn && old!.updatedAt > 0 && <button type="button" className="quiet" onClick={() => { void resetTemplate(old!.id); back(); notify({ text: `“${old!.name}” is back to how it came`, undo: () => void saveTemplate(old!) }) }}>Back to the original</button>}
            <button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary">{old ? 'Save' : 'Create'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export function JournalWindow({ w }: { w: JournalWin }) {
  const { data } = useApp()
  if (w.what === 'pick') return <TypePicker />
  if (w.what === 'write') return <Write w={w} />
  if (w.what === 'offer') return <Offer day={w.day} />
  if (w.what === 'new') return <NewTemplate />
  if (w.what === 'read') { const e = (w.trash ? data.entryTrash : data.entries).find(x => x.id === w.entry); return e ? <Read entry={e} /> : null }
  const id = w.what === 'start' ? w.template : w.id, t = data.templates.find(x => x.id === id) ?? null
  return w.what === 'start' ? t && <Start template={t} /> : <TemplateForm template={t} from={data.templates.find(x => x.id === w.from)} />
}
