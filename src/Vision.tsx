import { useState, type ClipboardEvent, type CSSProperties, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addImage, db, dropImage, editVision, saveProfile, saveVision } from './db'
import { goalState, shortDate, visionOf, type Vision as Dream } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { celebrate, cheer } from './feedback'
import { EmojiPicker } from './EmojiPicker'
import { download, shrink } from './image'
import { AreaPick, ColorPick, Modal } from './ui'

const useImage = (id: string | null) => useLiveQuery(async () => (id ? ((await db.images.get(id))?.data ?? '') : ''), [id], '')
const cover = (data: string) => (data ? ({ backgroundImage: `url("${data}")` } as CSSProperties) : undefined)
const HELP = ['How will you feel once it is real?', 'What do you see, hear and smell? Who is around you?', 'What becomes possible?', 'What will it ask of you: new responsibilities, things you give up?']

/** Choose, paste or download a picture. It is made small and kept inside the app. */
function ImageField({ value, onChange }: { value: string; onChange: (data: string) => void }) {
  const [address, setAddress] = useState('')
  const [state, setState] = useState('')
  const take = async (work: Promise<string>) => { setState('One moment…'); try { onChange(await work); setState(''); setAddress('') } catch (e) { setState(e instanceof Error ? e.message : 'This picture could not be used.') } }
  const paste = (e: ClipboardEvent) => { const file = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (file) { e.preventDefault(); void take(shrink(file)) } }
  return (
    <div className="image-field" onPaste={paste}>
      {value && <div className="image-now" style={cover(value)} />}
      <div className="row">
        <label className="file">{value ? 'Replace picture' : 'Upload a picture'}<input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) void take(shrink(f)); e.target.value = '' }} /></label>
        {value && <button type="button" className="quiet" onClick={() => onChange('')}>Remove</button>}
      </div>
      <div className="row"><input className="text" value={address} onChange={e => setAddress(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (address.trim()) void take(download(address)) } }} placeholder="Or paste a picture or its web address" aria-label="Web address of a picture" />
        {address.trim() && <button type="button" className="secondary" onClick={() => void take(download(address))}>Get it</button>}</div>
      {state && <p className="hint" role="status">{state}</p>}
    </div>
  )
}

/** The form for a vision, and for the life statement, which is written the same way. */
function VisionDialog({ vision, statement = false, close }: { vision: Dream | null; statement?: boolean; close: () => void }) {
  const { data, today, notify } = useApp(), me = data.profile, from = statement ? me : vision, picture = useImage(from?.image ?? null)
  const [f, set] = useState({ name: statement ? (me?.statement ?? '') : (vision?.name ?? ''), text: from?.text ?? '', icon: from?.icon ?? (statement ? '🌟' : ''), color: from?.color ?? '', areaId: vision?.areaId ?? null, image: null as string | null })
  const put = (c: Partial<typeof f>) => set(old => ({ ...old, ...c })), shown = f.image ?? picture
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return
    const old = from?.image ?? null, image = f.image === null ? old : f.image ? await addImage(f.image) : null
    if (old && image !== old) void dropImage(old)
    const look = { icon: f.icon || '⭐', color: f.color || '#7a3fe0', text: f.text.trim(), image }
    void (statement ? saveProfile(me, { ...look, statement: f.name.trim() }) : saveVision(vision, { ...look, name: f.name.trim(), areaId: f.areaId }, data.visions, today))
    close()
  }
  const remove = () => {
    void editVision(vision!.id, { deleted: true })
    notify({ text: `Deleted “${vision!.name}”. Its goals and habits are kept.`, undo: () => void editVision(vision!.id, { deleted: false }) })
    close()
  }
  return (
    <Modal value={f} name={statement ? 'your life statement' : f.name.trim() || 'this vision'} onClose={close} className="wide-dialog">
      {() => (
        <form onSubmit={e => void save(e)}>
          <h2>{statement ? 'Your life statement' : vision ? 'Edit vision' : 'New vision'}</h2>
          {statement ? <label className="field">Who will you be, what will you give in return, and by when?<textarea className="text" autoFocus rows={4} value={f.name} onChange={e => put({ name: e.target.value })} maxLength={1200} placeholder={`I${me?.name ? `, ${me.name},` : ''} will … In return I will give … By … I will have …`} /></label>
            : <label className="field">What is the dream?<input className="text" autoFocus required value={f.name} onChange={e => put({ name: e.target.value })} maxLength={100} placeholder="A house by the sea" /></label>}
          <div className="row"><EmojiPicker value={f.icon} onPick={icon => put({ icon })} label="Emoji" />{!statement && <AreaPick value={f.areaId} onPick={areaId => put({ areaId })} />}<ColorPick value={f.color} onPick={color => put({ color })} /></div>
          {!statement && <p className="hint">Goals, projects, tasks and habits linked to it take this emoji, colour and area.</p>}
          <fieldset><legend>Picture</legend><ImageField value={shown} onChange={image => put({ image })} /></fieldset>
          <label className="field">{statement ? 'The longer story' : 'Describe it as if you were there'}<textarea className="text" rows={9} value={f.text} onChange={e => put({ text: e.target.value })} placeholder={HELP.join('\n')} /></label>
          <div className="dialog-actions">
            {vision && <button type="button" className="danger" onClick={remove}>Delete vision</button>}
            <button type="button" className="quiet" onClick={close}>Cancel</button><button className="primary">{statement || vision ? 'Save changes' : 'Add vision'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

/** The whole story, with its picture on top. */
function Story({ vision: v, onEdit, onClose }: { vision: Dream | null; onEdit: () => void; onClose: () => void }) {
  const { data, today, go } = useApp(), me = data.profile, x = v ?? me!, picture = useImage(x.image)
  const goals = v ? data.goals.filter(g => visionOf(data, g)?.id === v.id) : [], habits = v ? data.habits.filter(h => visionOf(data, h)?.id === v.id) : [], projects = v ? data.tasks.filter(t => t.isProject && visionOf(data, t)?.id === v.id) : []
  return (
    <Modal name={v?.name ?? 'your life statement'} onClose={onClose} className="story">
      {close => (
        <article style={paint(x.color || '#7a3fe0')}>
          <div className="story-cover" style={cover(picture)} data-plain={!picture} />
          <div className="story-body">
            <span className="story-icon">{x.icon}</span>
            <div className="section-head">{v ? <h2>{v.name}</h2> : <span />}<span><button className="quiet" onClick={onEdit}>Edit</button><button className="quiet" autoFocus onClick={close}>Close</button></span></div>
            {!v && <p className="statement">{me!.statement}</p>}
            {v?.doneDay && <p className="hint">Achieved on {shortDate(v.doneDay)}</p>}
            {x.text ? x.text.split(/\n{2,}/).map((p, i) => <p key={i} className="story-text">{p}</p>) : <p className="hint">Nothing written yet. {HELP[0]}</p>}
            {goals.length > 0 && <><h3>Goals</h3><ul className="goal-lines">{goals.map(g => { const s = goalState(data, g, today); return <li key={g.id}><button onClick={() => { close(); go('goals') }}><span>{g.name}</span><span className="num">{s.status === 'done' ? 'Completed' : `${Math.round(s.portion * 100)}%`}</span></button><div className="progress-line"><i style={{ width: `${s.portion * 100}%` }} /></div></li> })}</ul></>}
            {(habits.length > 0 || projects.length > 0) && <><h3>What moves it forward</h3><div className="fed">{habits.map(h => <button key={h.id} className="tag" onClick={() => { close(); go('habits') }}>{h.icon} {h.name}</button>)}{projects.map(p => <button key={p.id} className="tag" onClick={() => { close(); go('projects') }}>{p.title}</button>)}</div></>}
            {v && <div className="row story-end">{v.doneDay ? <button className="quiet" onClick={() => void editVision(v.id, { doneDay: null })}>Not achieved after all</button> : <button className="secondary" onClick={e => { cheer(e.currentTarget, 3); celebrate(0); void editVision(v.id, { doneDay: today }) }}>I achieved this</button>}</div>}
          </div>
        </article>
      )}
    </Modal>
  )
}

function Card({ vision: v, onOpen }: { vision: Dream; onOpen: () => void }) {
  const { data } = useApp(), picture = useImage(v.image), area = data.areas.find(a => a.id === v.areaId), goals = data.goals.filter(g => g.visionId === v.id && !g.doneDay).length
  return (
    <button className="vision-card" style={{ ...paint(v.color || '#7a3fe0'), ...cover(picture) }} data-plain={!picture} data-done={!!v.doneDay} onClick={onOpen}>
      <span className="vision-text"><span className="story-icon">{v.icon}</span><strong>{v.name}</strong><span>{[v.doneDay && `Achieved on ${shortDate(v.doneDay)}`, area?.name, goals > 0 && `${goals} goal${goals === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span></span>
    </button>
  )
}

export function Vision() {
  const { visions, profile: me } = useApp().data, picture = useImage(me?.image ?? null)
  const [open, setOpen] = useState<string | null>(null)
  const [edit, setEdit] = useState<string | null>(null)
  const find = (id: string | null) => visions.find(v => v.id === id) ?? null, list = [...visions].sort((a, b) => Number(!!a.doneDay) - Number(!!b.doneDay))
  return (
    <>
      <button className="statement-banner" style={{ ...paint(me?.color || '#7a3fe0'), ...cover(picture) }} data-plain={!picture} onClick={() => (me?.statement ? setOpen('me') : setEdit('me'))}>
        <span className="vision-text">
          <span className="story-icon">{me?.icon || '🌟'}</span>
          {me?.statement ? <span className="statement">{me.statement}</span> : <><strong>Write your life statement</strong><span>Who you will be, what you will give for it, and by when. Everything else in here serves it.</span></>}
        </span>
      </button>
      <div className="page-head"><h1>Vision</h1><button className="primary" onClick={() => setEdit('new')}>Add vision</button></div>
      {!visions.length && <p>A vision is a dream you can see: what it looks like, how it feels, who is there. Goals, projects and habits can then grow from it.</p>}
      <div className="visions">{list.map(v => <Card key={v.id} vision={v} onOpen={() => setOpen(v.id)} />)}</div>
      {open && (open === 'me' ? me : find(open)) && <Story vision={find(open)} onEdit={() => { setEdit(open); setOpen(null) }} onClose={() => setOpen(null)} />}
      {edit && <VisionDialog key={edit} vision={find(edit)} statement={edit === 'me'} close={() => setEdit(null)} />}
    </>
  )
}
