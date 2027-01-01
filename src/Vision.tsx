import { useState, type ClipboardEvent, type CSSProperties, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addImage, db, dropImage, dropItem, saveProfile, saveVision } from './db'
import { shortDate, type Vision as Dream } from './logic'
import { useApp } from './app-context'
import { useExample } from './examples'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { download, shrink } from './image'
import { usePress } from './press'
import { AreaPick, ColorPick, count, Finished, Modal, useSave } from './ui'

export const useImage = (id: string | null) => useLiveQuery(async () => (id ? ((await db.images.get(id))?.data ?? '') : ''), [id], '')
export const cover = (data: string) => (data ? ({ backgroundImage: `url("${data}")` } as CSSProperties) : undefined)
export const HELP = ['How will you feel once it is real?', 'What do you see, hear and smell? Who is around you?', 'What becomes possible?', 'What will it ask of you: new responsibilities, things you give up?']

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
        {value && <button type="button" className="quiet danger-quiet" onClick={() => onChange('')}>Remove</button>}
      </div>
      <div className="row"><input className="text" value={address} onChange={e => setAddress(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (address.trim()) void take(download(address)) } }} placeholder="Or paste a picture or its web address" aria-label="Web address of a picture" />
        {address.trim() && <button type="button" className="secondary" onClick={() => void take(download(address))}>Get it</button>}</div>
      {state && <p className="hint" role="status">{state}</p>}
    </div>
  )
}

/** The form for a vision, and for the life statement, which is written the same way. */
export function VisionForm({ vision, statement = false }: { vision: Dream | null; statement?: boolean }) {
  const { data, today, notify, back: close } = useApp(), example = useExample('visions'), me = data.profile, from = statement ? me : vision, picture = useImage(from?.image ?? null)
  const [f, set] = useState({ name: statement ? (me?.statement ?? '') : (vision?.name ?? ''), text: from?.text ?? '', icon: from?.icon ?? (statement ? '🌟' : ''), color: from?.color ?? '', areaId: vision?.areaId ?? null, image: null as string | null })
  const put = (c: Partial<typeof f>) => set(old => ({ ...old, ...c })), shown = f.image ?? picture
  const saving = useSave(close)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (f.name.trim()) saving(async () => {
      const old = from?.image ?? null, image = f.image === null ? old : f.image ? await addImage(f.image) : null
      const look = { icon: f.icon || '⭐', color: f.color || '#7a3fe0', text: f.text.trim(), image }
      await (statement ? saveProfile(me, { ...look, statement: f.name.trim() }) : saveVision(vision, { ...look, name: f.name.trim(), areaId: f.areaId }, data.visions, today))
      // Only once nothing uses it any more.
      if (old && image !== old) await dropImage(old)
    })
  }
  const remove = () => {
    void dropItem('visions', vision!.id, true)
    notify({ text: `Deleted “${vision!.name}”. Its goals and habits are kept.`, undo: () => void dropItem('visions', vision!.id, false) })
  }
  return (
    <Modal value={f} name={statement ? 'your life statement' : f.name.trim() || 'this vision'} onClose={close} className="form-window wide-dialog">
      {() => (
        <form onSubmit={save}>
          <h2>{statement ? 'Your life statement' : vision ? 'Edit vision' : 'New vision'}</h2>
          {statement ? <label className="field">Who will you be, what will you give in return, and by when?<textarea className="text" autoFocus rows={4} value={f.name} onChange={e => put({ name: e.target.value })} maxLength={1200} placeholder={`I${me?.name ? `, ${me.name},` : ''} will … In return I will give … By … I will have …`} /></label>
            : <label className="field">What is the dream?<input className="text" autoFocus={!vision} required value={f.name} onChange={e => put({ name: e.target.value })} maxLength={100} placeholder={example} /></label>}
          <div className="row"><EmojiPicker value={f.icon} onPick={icon => put({ icon })} label="Emoji" />{!statement && <AreaPick value={f.areaId} onPick={areaId => put({ areaId })} />}<ColorPick value={f.color} onPick={color => put({ color })} /></div>
          {!statement && <p className="hint">Goals, projects, tasks and habits linked to it take this colour and area.</p>}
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

function Card({ vision: v }: { vision: Dream }) {
  const { data, view, edit } = useApp(), picture = useImage(v.image), area = data.areas.find(a => a.id === v.areaId), goals = data.goals.filter(g => g.visionId === v.id && !g.doneDay).length, press = usePress(() => view('visions', v.id), () => edit('visions', v.id))
  return (
    <button className="vision-card" style={{ ...paint(v.color || '#7a3fe0'), ...cover(picture) }} data-plain={!picture} data-done={!!v.doneDay} {...press}>
      <span className="vision-text"><span className="story-icon">{v.icon}</span><strong>{v.name}</strong><span>{[v.doneDay && `Achieved on ${shortDate(v.doneDay)}`, area?.name, goals > 0 && `${goals} goal${goals === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span></span>
    </button>
  )
}

export function Vision() {
  const { data: { visions, profile: me }, view, edit, create } = useApp(), picture = useImage(me?.image ?? null), open = visions.filter(v => !v.doneDay), done = visions.filter(v => v.doneDay)
  const press = usePress(() => (me?.statement ? view : edit)('visions', 'me'), () => edit('visions', 'me'))
  return (
    <>
      <button className="statement-banner" style={{ ...paint(me?.color || '#7a3fe0'), ...cover(picture) }} data-plain={!picture} {...press}>
        <span className="vision-text">
          <span className="story-icon">{me?.icon || '🌟'}</span>
          {me?.statement ? <span className="statement">{me.statement}</span> : <><strong>Write your life statement</strong><span>Who you will be, what you will give for it, and by when. Everything else in here serves it.</span></>}
        </span>
      </button>
      <div className="page-head"><h1>Vision</h1><button className="primary" onClick={() => create('visions')}>Add vision</button></div>
      {!visions.length && <p>A vision is a dream you can see: what it looks like, how it feels, who is there. Goals, projects and habits can then grow from it.</p>}
      <div className="visions">{open.map(v => <Card key={v.id} vision={v} />)}</div>
      {done.length > 0 && <Finished label={<>Achieved <span>{count(done.length, 'vision')}</span></>} items={done}>{shown => <div className="visions">{shown.map(v => <Card key={v.id} vision={v} />)}</div>}</Finished>}
    </>
  )
}
