import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addArea, db, editArea, exportBackup, importBackup, realignWeeks, saveProfile } from './db'
import { playDone } from './feedback'
import { clock, COLORS, dayKey, parseTime, shortDate, type Area } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { standardName } from './Menu'
import { MENU, setPrefs, usePrefs, type MenuItem, type Page } from './prefs'
import { Check, Choice } from './ui'

function AreaRow({ area }: { area: Area }) {
  const { notify } = useApp()
  const [name, setName] = useState(area.name)
  const save = () => {
    if (!name.trim()) setName(area.name)
    else if (name.trim() !== area.name) void editArea(area.id, { name: name.trim() })
  }
  const remove = () => {
    void editArea(area.id, { deleted: true })
    notify({ text: `Deleted “${area.name}”. What was in it is kept.`, undo: () => void editArea(area.id, { deleted: false }) })
  }
  return (
    <li>
      <EmojiPicker value={area.icon} onPick={icon => void editArea(area.id, { icon })} label={`Icon of ${area.name}`} />
      <input className="text" aria-label={`Name of ${area.name}`} value={name} maxLength={30} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <button className="quiet" aria-label={`Delete ${area.name}`} onClick={remove}>Delete</button>
    </li>
  )
}

function Areas() {
  const { areas } = useApp().data
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('⭐')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    void addArea(name.trim(), icon, areas)
    setName(''); setIcon('⭐')
  }
  return (
    <section>
      <h2>Areas of life</h2>
      <p>Visions, goals, projects, tasks and habits can each belong to one. Rename them or add your own.</p>
      <ul className="areas">{areas.map(a => <AreaRow key={a.id} area={a} />)}</ul>
      <form className="areas-new" onSubmit={submit}>
        <EmojiPicker value={icon} onPick={setIcon} label="Icon of the new area" />
        <input className="text" aria-label="New area" placeholder="Family" value={name} maxLength={30} onChange={e => setName(e.target.value)} />
        <button className="primary">Add area</button>
      </form>
    </section>
  )
}

function MenuEditor() {
  const { menu } = usePrefs()
  const put = (c: Partial<typeof menu>) => setPrefs({ menu: { ...menu, ...c } })
  const swap = <T,>(list: T[], i: number, by: number) => { const l = [...list]; [l[i], l[i + by]] = [l[i + by], l[i]]; return l }
  const row = (m: MenuItem, i: number, size: number, move: (by: number) => void) => (
    <div className="menu-row" data-hidden={menu.hidden.includes(m)}>
      <input className="text" aria-label={`Name of ${standardName(m)}`} value={menu.names[m] ?? ''} placeholder={standardName(m)} maxLength={20} onChange={e => put({ names: { ...menu.names, [m]: e.target.value } })} />
      <button className="quiet" aria-label={`Move ${standardName(m)} up`} disabled={i === 0} onClick={() => move(-1)}>↑</button>
      <button className="quiet" aria-label={`Move ${standardName(m)} down`} disabled={i === size - 1} onClick={() => move(1)}>↓</button>
      <button className="quiet" aria-pressed={!menu.hidden.includes(m)} disabled={m === 'today'} onClick={() => put({ hidden: menu.hidden.includes(m) ? menu.hidden.filter(x => x !== m) : [...menu.hidden, m] })}>{menu.hidden.includes(m) ? 'Show' : 'Hide'}</button>
    </div>
  )
  return (
    <section>
      <h2>Menu</h2>
      <p>Rename, reorder or hide pages. Hiding a page never deletes what is in it.</p>
      <ul className="menu-editor">
        {menu.top.map((m, i) => (
          <li key={m}>
            {row(m, i, menu.top.length, by => put({ top: swap(menu.top, i, by) }))}
            {(m === 'activity' || m === 'structure') && <ul>{menu[m].map((p: Page, k) => <li key={p}>{row(p, k, menu[m].length, by => put({ [m]: swap(menu[m], k, by) }))}</li>)}</ul>}
          </li>
        ))}
      </ul>
      {JSON.stringify(menu) !== JSON.stringify(MENU) && <button className="quiet reset" onClick={() => setPrefs({ menu: MENU })}>Back to the standard menu</button>}
    </section>
  )
}

function HourField({ value, label, onSave }: { value: number; label: string; onSave: (m: number) => void }) {
  const [text, setText] = useState(clock(value % 1440)), { hours } = usePrefs()
  useEffect(() => setText(clock(value % 1440)), [value, hours])
  const save = () => { const m = parseTime(text); if (m === null) setText(clock(value % 1440)); else onSave(m) }
  return <label className="field">{label}<input className="text time" value={text} onChange={e => setText(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
}

const saveFile = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function Settings() {
  const { notify, data, today } = useApp(), prefs = usePrefs(), { profile } = data
  const [name, setName] = useState(profile?.name ?? '')
  const safety = useLiveQuery(() => db.safety.toArray(), [])?.at(-1)
  const between = (from: number, to: number) => {
    const end = to === 0 ? 1440 : to
    if (end - from < 60) return notify({ text: 'The calendar needs to show at least one hour.' })
    setPrefs({ from, to: end })
  }
  const save = async () => saveFile(await exportBackup(), `yagmi-backup-${dayKey(new Date())}.json`)
  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target, file = input.files?.[0]
    if (!file) return
    try {
      const n = await importBackup(await file.text())
      notify({ text: n ? `Backup loaded: ${n} ${n === 1 ? 'entry' : 'entries'} added or updated` : 'Everything in this backup is already here' })
    } catch (err) {
      notify({ text: err instanceof Error ? err.message : 'The backup could not be loaded.' })
    }
    input.value = ''
  }

  return (
    <div className="settings">
      <h1>Settings</h1>
      <section>
        <h2>You</h2>
        <label className="field">Your name<input className="text" value={name} maxLength={40} placeholder="Bruce" onChange={e => setName(e.target.value)} onBlur={() => { if (name.trim() !== (profile?.name ?? '')) void saveProfile(profile, { name: name.trim() }) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
      </section>
      <section>
        <h2>Display</h2>
        <Choice label="Theme" value={prefs.theme} onPick={theme => setPrefs({ theme })} options={[['dark', 'Dark'], ['light', 'Light']]} />
        <p className="hint">The day’s progress bar shows</p>
        <Choice label="Progress bar" value={prefs.bar} onPick={bar => setPrefs({ bar })} options={[['all', 'Habits and tasks together'], ['habits', 'Only habits'], ['split', 'One bar for each']]} />
        <Check on={prefs.sound} onChange={sound => { setPrefs({ sound }); playDone(4) }}>Sounds</Check>
        <Check on={prefs.motion} onChange={motion => setPrefs({ motion })}>Animations</Check>
      </section>
      <section>
        <h2>Dates and times</h2>
        <div className="row"><span className="row-name">Weeks start on</span><Choice label="Weeks start on" value={prefs.weekStart} onPick={weekStart => { setPrefs({ weekStart }); void realignWeeks(data.habits, today) }} options={[[1, 'Monday'], [0, 'Sunday']]} /></div>
        <div className="row"><span className="row-name">Clock</span><Choice label="Clock" value={prefs.hours} onPick={hours => setPrefs({ hours })} options={[[24, '24 hours'], [12, 'AM / PM']]} /></div>
        <div className="row"><span className="row-name">Calendar shows</span><HourField label="From" value={prefs.from} onSave={m => between(m, prefs.to)} /><HourField label="To" value={prefs.to} onSave={m => between(prefs.from, m)} />
          {(prefs.from > 0 || prefs.to < 1440) && <button className="quiet" onClick={() => setPrefs({ from: 0, to: 1440 })}>Full day</button>}</div>
      </section>
      <Areas />
      {prefs.palette.length > 0 && (
        <section>
          <h2>Your colours</h2>
          <p>Press a colour to take it out of your palette. What already uses it keeps it.</p>
          <div className="colors">{prefs.palette.filter(c => !COLORS.includes(c)).map(c => <button key={c} style={paint(c)} title={c} aria-label={`Remove ${c}`} onClick={() => setPrefs({ palette: prefs.palette.filter(x => x !== c) })} />)}</div>
        </section>
      )}
      <MenuEditor />
      <section>
        <h2>Your data</h2>
        <p>Everything you enter stays in this browser on this device. Clearing the browser’s site data erases it, so save a backup now and then.</p>
        {safety && <p className="hint">Before the big update, the app kept a copy of your data from {shortDate(safety.day)}. <button className="link" onClick={() => saveFile(safety.text, `yagmi-before-update-${safety.day}.json`)}>Save that copy</button></p>}
        <div className="data-actions">
          <button className="primary" onClick={() => void save()}>Save a backup</button>
          <label className="file">Load a backup<input type="file" accept="application/json,.json" onChange={e => void load(e)} /></label>
        </div>
        <p className="hint">Loading merges the backup with what is here. When both have the same entry, the latest edit is kept.</p>
      </section>
      <section>
        <h2>About</h2>
        <p>YAGMI is free software under the AGPL-3.0 license. <a href="https://github.com/Nichelito/YAGMI">See the source code</a></p>
      </section>
    </div>
  )
}
