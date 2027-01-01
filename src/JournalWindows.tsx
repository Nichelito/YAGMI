import { useEffect, useRef, useState, type FormEvent } from 'react'
import { deleteEntry, deleteTemplate, newTemplateId, resetTemplate, saveEntry, saveTemplate } from './db'
import { playDone, playEvening, tap } from './feedback'
import { canComplete, draftOf, entryId, EVENING, FIXED, isBlank, isComplete, longDate, nameDay, openFields, SCORE, scoreEmojis, type Entry, type Field, type Question, type Template } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { usePress } from './press'
import { RichText } from './RichText'
import { Check, Choice, ColorPick, Modal, MonthPanel, PopButton, useSave } from './ui'

/** `entry` is how it was saved a moment ago. `evening` came from the Today page: what is left of the evening's three follows. */
export type JournalWin = { what: 'pick' } | { what: 'start'; template: string } | { what: 'write'; template: string; day: string; evening?: boolean; step?: number; entry?: Entry } | { what: 'read'; entry: string } | { what: 'template'; id: string | null } | { what: 'offer'; day: string }

const when = (day: string, today: string) => { const n = nameDay(day, today); return n[0].toUpperCase() + n.slice(1) }
/** A question can start with a line of its own, such as "WINS". */
function Asked({ q, n }: { q: Question; n?: number }) {
  const at = q.text.indexOf('\n')
  return <h3 className="asked">{n !== undefined && <span className="asked-number">{n}</span>}<span>{at > 0 && <small>{q.text.slice(0, at)}</small>}{q.text.slice(at + 1)}</span></h3>
}
const Deeper = ({ text }: { text: string }) => <details className="deeper"><summary>🔍 Go deeper</summary><RichText text={text} /></details>

// ---- A new entry ----

function TypeCard({ t, onOpen }: { t: Template; onOpen: () => void }) {
  const { journal } = useApp(), edit = () => journal({ what: 'template', id: t.id }), press = usePress(onOpen, edit)
  return (
    <li className="type-card" style={paint(t.color)}>
      <button className="type-open" {...press}><span className="type-icon">{t.icon}</span><span><strong>{t.name}</strong>{t.subtitle && <small>{t.subtitle}</small>}</span></button>
      <button className="mini" aria-label={`Edit ${t.name}`} title="Edit this template" onClick={edit}>⋯</button>
    </li>
  )
}
function TypePicker() {
  const { data, back, journal, notify } = useApp(), hidden = data.templates.filter(t => t.hidden)
  const restore = (t: Template) => { void saveTemplate({ ...t, hidden: false }); notify({ text: `“${t.name}” is back`, undo: () => void saveTemplate(t) }) }
  return (
    <Modal name="new entry" onClose={back} className="view-window">
      {close => (
        <>
          <h2>What do you want to write?</h2>
          <ul className="type-cards">{data.templates.filter(t => !t.hidden).map(t => <TypeCard key={t.id} t={t} onOpen={() => journal({ what: 'start', template: t.id })} />)}</ul>
          <div className="type-more">
            <button className="secondary" onClick={() => journal({ what: 'template', id: null })}>+ Create new Template</button>
            {hidden.length > 0 && <PopButton label="Deleted templates" className="quiet" panel="list" button={`Restore a deleted one (${hidden.length})`}>{shut => hidden.map(t => <button key={t.id} onClick={() => { restore(t); shut() }}>{t.icon} {t.name}</button>)}</PopButton>}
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
  const start = () => { const there = data.entries.find(e => e.id === entryId(t.id, day)); if (there) setTaken(there); else journal({ what: 'write', template: t.id, day }, 'all') }
  return (
    <Modal name={t.name} onClose={back} className="form-window">
      {close => taken ? (
        <>
          <h2>{taken.icon} There is already one</h2>
          <p>{when(day, today)} has a {t.name} entry{isComplete(taken) ? '' : ', still incomplete'}. There is one of each type per day.</p>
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

function NumberField({ field: f, value, faces, onChange }: { field: Field; value: number | undefined; faces?: string[]; onChange: (v: number | undefined) => void }) {
  const few = f.max - f.min <= 10, all = few ? Array.from({ length: f.max - f.min + 1 }, (_, i) => f.min + i) : []
  if (few) return <div className={`scale ${faces ? 'faces' : ''}`} role="group" aria-label={f.label || 'Your number'}>{all.map((n, i) => <button type="button" key={n} aria-pressed={n === value} aria-label={faces ? `${n} of ${f.max}` : undefined} onClick={() => onChange(n === value && !f.required ? undefined : n)}>{faces?.[i] ?? n}</button>)}</div>
  return <div className="row"><input className="text amount" type="number" aria-label={f.label || 'Your number'} min={f.min} max={f.max} value={value ?? ''} onChange={e => { const n = e.target.valueAsNumber; onChange(Number.isFinite(n) ? n : undefined) }} onBlur={() => { if (value !== undefined) onChange(Math.max(f.min, Math.min(f.max, value))) }} /><span className="hint">from {f.min} to {f.max}</span></div>
}
function Answer({ field: f, entry: e, first, onChange }: { field: Field; entry: Entry; first: boolean; onChange: (v: string | number | undefined) => void }) {
  const v = e.answers[f.id]
  if (f.kind === 'number') return <div className="answer">{f.label && <span className="answer-name">{f.label}</span>}<NumberField field={f} value={typeof v === 'number' ? v : undefined} faces={e.templateId === SCORE ? scoreEmojis(e.day) : undefined} onChange={onChange} /></div>
  const text = typeof v === 'string' ? v : ''
  return (
    <label className="answer">{f.label && <span className="answer-name">{f.label}</span>}
      <textarea className={`text ${f.limit ? 'short' : ''}`} data-first={first || undefined} aria-label={f.label || 'Your answer'} rows={f.limit ? 2 : 5} maxLength={f.limit ?? undefined} value={text} placeholder={f.required ? '' : 'Optional'} onChange={ev => onChange(ev.target.value)} />
      {f.limit && text.length > f.limit - 40 && <small className="left">{f.limit - text.length} left</small>}
    </label>
  )
}
/** Questions one after the other. Everything is saved while you write, so closing the window never loses a word. */
function Write({ w }: { w: Extract<JournalWin, { what: 'write' }> }) {
  const { data, today, back, journal, notify } = useApp(), id = entryId(w.template, w.day)
  const [e, setE] = useState(() => w.entry ?? data.entries.find(x => x.id === id) ?? draftOf(data.templates.find(t => t.id === w.template)!, w.day, Date.now()))
  const [step, setStep] = useState(w.step ?? 0), [was] = useState(() => (isComplete(e) ? e : null)), body = useRef<HTMLDivElement>(null)
  const now = useRef(e), saved = useRef(w.entry ?? data.entries.find(x => x.id === id) ?? null), waiting = useRef<number | undefined>(undefined), gone = useRef(false)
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
      if (!gone.current && saved.current && isBlank(now.current) && !now.current.done) void deleteEntry(now.current)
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
      if (evening) { const n = EVENING.filter(t => t === x.templateId || data.entries.some(o => o.id === entryId(t, x.day) && isComplete(o))).length; setTimeout(() => playEvening(n, x.icon), 40) }
      else playDone(3, 3)
    }
    const left = w.evening && EVENING.some(t => t !== x.templateId && !data.entries.some(o => o.id === entryId(t, x.day) && isComplete(o)))
    if (left) journal({ what: 'offer', day: x.day }, true)
    else { back(); if (!was) notify({ text: `${x.name} is complete` }) }
  }
  const remove = () => { flush(); gone.current = true; const x = now.current; if (saved.current) { void deleteEntry(x); notify({ text: `Deleted ${x.name}, ${nameDay(x.day, today)}`, undo: () => void saveEntry(x) }) } back() }
  const forward = () => (last ? complete() : setStep(step + 1))
  return (
    <Modal name={e.name} onClose={back} className="view-window write-window">
      {close => (
        <form onSubmit={ev => { ev.preventDefault(); forward() }} onKeyDown={ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); forward() } }}>
          <div className="write-head"><h2>{e.icon} {e.name}</h2><span className="hint">{when(e.day, today)}</span></div>
          {e.questions.length > 1 && <ol className="stepper" aria-label="Questions">{e.questions.map((x, i) => <li key={x.id} data-filled={x.fields.some(f => e.answers[f.id] !== undefined) && !openFields(x, e).length}><button type="button" aria-label={`Question ${i + 1}`} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>{i + 1}</button></li>)}</ol>}
          <div ref={body} className="write-body">
            <Asked q={q} />
            {q.hint && <RichText text={q.hint} className="hint" />}
            {q.more && <Deeper key={q.id} text={q.more} />}
            {q.fields.map((f, i) => <Answer key={f.id} field={f} entry={e} first={i === q.fields.findIndex(x => x.kind === 'text')} onChange={answer(f)} />)}
          </div>
          {last && !ready && <p className="hint write-missing">{e.questions.length > 1 ? <>To complete it, answer question {missing.map((n, i) => <span key={n}>{i > 0 && (i === missing.length - 1 ? ' and ' : ', ')}<button type="button" className="as-link" onClick={() => setStep(n - 1)}>{n}</button></span>)}.</> : q.fields.filter(f => f.required).length === 1 && q.fields.length > 1 ? (q.fields[0].kind === 'number' ? 'Choose one to complete it.' : 'Fill in at least the first field to complete it.') : 'Fill it in to complete it.'}</p>}
          <div className="dialog-actions">
            {(was || data.entries.some(x => x.id === id)) && <button type="button" className="danger" onClick={remove}>Delete</button>}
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
/** After one of the evening's entries: what is left of the three. */
function Offer({ day }: { day: string }) {
  const { data, back, journal } = useApp(), left = EVENING.filter(t => !data.entries.some(e => e.id === entryId(t, day) && isComplete(e))).map(id => data.templates.find(t => t.id === id)!)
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
  const { today, back, journal } = useApp(), edit = (step = 0) => journal({ what: 'write', template: e.templateId, day: e.day, step })
  const shown = (f: Field) => { const v = e.answers[f.id]; return v === undefined ? null : f.kind === 'number' ? <p key={f.id} className="given number">{e.templateId === SCORE && <span>{scoreEmojis(e.day)[Number(v) - 1]}</span>}<b>{v}</b><small>/ {f.max}</small></p> : <p key={f.id} className="given">{f.label && <small>{f.label}</small>}{v}</p> }
  return (
    <Modal name={e.name} onClose={back} className="view-window">
      {close => (
        <>
          <div className="write-head"><h2>{e.icon} {e.name}</h2><span className="hint">{longDate(e.day)}{e.day === today ? ' (today)' : ''}</span>{!isComplete(e) && <span className="tag incomplete">Incomplete</span>}</div>
          {e.questions.map((q, i) => {
            const all = q.fields.map(shown).filter(Boolean)
            return <section key={q.id} className="read-part"><Asked q={q} n={e.questions.length > 1 ? i + 1 : undefined} />{q.hint && <RichText text={q.hint} className="hint" />}{q.more && <Deeper text={q.more} />}{all.length ? all : <button className="given nothing" onClick={() => edit(i)}>Nothing written</button>}</section>
          })}
          <div className="dialog-actions"><button className="secondary" onClick={close}>Close</button><button className="primary" autoFocus onClick={() => edit()}>{isComplete(e) ? 'Edit' : 'Continue'}</button></div>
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
function TemplateForm({ template: old }: { template: Template | null }) {
  const { data, back, notify } = useApp(), fixed = !!old && FIXED.includes(old.id), builtIn = !!old && old.createdAt === 0
  const [t, setT] = useState<Template>(() => old ?? { id: newTemplateId(), name: '', subtitle: '', description: '', icon: '📓', color: '#2f5bea', order: Math.max(0, ...data.templates.map(x => x.order)) + 1, hidden: false, createdAt: Date.now(), updatedAt: 0, deleted: false, questions: [blankQuestion()] })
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
  const remove = () => {
    if (builtIn) void saveTemplate({ ...old!, hidden: true })
    else void deleteTemplate(old!)
    back()
    notify({ text: `Deleted the template “${old!.name}”. Its entries are kept.`, undo: () => void saveTemplate(old!) })
  }
  return (
    <Modal value={t} name={t.name.trim() || 'this template'} onClose={back} className="form-window wide-dialog">
      {close => (
        <form onSubmit={save}>
          <h2>{old ? fixed ? `${old.name}` : 'Edit template' : 'New template'}</h2>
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
            {old && !fixed && <button type="button" className="danger" onClick={remove}>Delete</button>}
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
  if (w.what === 'read') { const e = data.entries.find(x => x.id === w.entry); return e ? <Read entry={e} /> : null }
  const id = w.what === 'start' ? w.template : w.id, t = data.templates.find(x => x.id === id) ?? null
  return w.what === 'start' ? t && <Start template={t} /> : <TemplateForm template={t} />
}
