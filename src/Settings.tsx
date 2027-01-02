import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { addArea, editArea, importBackup, realignWeeks, saveProfile } from './db'
import { playDone } from './feedback'
import { desk } from './desktop'
import { saveBackup } from './file'
import { VaultPart, VersionPart } from './VaultSettings'
import { clock, COLORS, EVENING, GRATITUDE, parseTime, SCORE, WINS, type Area } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { useExample } from './examples'
import { MenuEditor } from './MenuEditor'
import { setPrefs, usePrefs } from './prefs'
import { Check, Choice, LineField } from './ui'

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
      <LineField aria-label={`Name of ${area.name}`} value={name} maxLength={30} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <button className="quiet danger-quiet" aria-label={`Delete ${area.name}`} onClick={remove}>Delete</button>
    </li>
  )
}

function Areas() {
  const { areas } = useApp().data
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('⭐'), example = useExample('areas')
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
        <LineField aria-label="New area" placeholder={example} value={name} maxLength={30} onChange={e => setName(e.target.value)} />
        <button className="primary">Add area</button>
      </form>
    </section>
  )
}

function HourField({ value, label, onSave }: { value: number; label: string; onSave: (m: number) => void }) {
  const [text, setText] = useState(clock(value % 1440)), { hours } = usePrefs()
  useEffect(() => setText(clock(value % 1440)), [value, hours])
  const save = () => { const m = parseTime(text); if (m === null) setText(clock(value % 1440)); else onSave(m) }
  return <label className="field">{label}<input className="text time" value={text} onChange={e => setText(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
}

export function Settings() {
  const { notify, data, today, unreadable } = useApp(), prefs = usePrefs(), { profile } = data
  const [name, setName] = useState(profile?.name ?? '')
  const [menu, setMenu] = useState(false)
  const between = (from: number, to: number) => {
    const end = to === 0 ? 1440 : to
    if (end - from < 60) return notify({ text: 'The calendar needs to show at least one hour.' })
    setPrefs({ from, to: end })
  }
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
        <label className="field">Your name<LineField value={name} maxLength={40} placeholder="Bruce" onChange={e => setName(e.target.value)} onBlur={() => { if (name.trim() !== (profile?.name ?? '')) void saveProfile(profile, { name: name.trim() }) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
      </section>
      <section>
        <h2>Display</h2>
        <Choice label="Theme" value={prefs.theme} onPick={theme => setPrefs({ theme })} options={[['dark', 'Dark'], ['light', 'Light']]} />
        <p className="hint">The day’s progress bar shows</p>
        <Choice label="Progress bar" value={prefs.bar} onPick={bar => setPrefs({ bar })} options={[['all', 'Habits and tasks together'], ['habits', 'Only habits'], ['split', 'One bar for each']]} />
        <p className="hint">Sounds</p>
        <Choice label="Sounds" value={prefs.sound} onPick={sound => { setPrefs({ sound }); playDone(4) }} options={[['none', 'None'], ['minimal', 'Minimalist'], ['full', 'Full']]} />
        <p className="hint">Timers ring either way. Their sounds are chosen on the Timers page.</p>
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
      <section>
        <h2>Journal</h2>
        <p>What the Today page asks you in the evening, one after the other. You can always write all of them in the journal, too.</p>
        {([[SCORE, 'Day Score'], [WINS, 'Wins'], [GRATITUDE, 'Gratitude']] as const).map(([id, name]) => <Check key={id} on={prefs.evening.includes(id)} onChange={on => setPrefs({ evening: EVENING.filter(t => (t === id ? on : prefs.evening.includes(t))) })}>{name}</Check>)}
      </section>
      {prefs.palette.length > 0 && (
        <section>
          <h2>Your colours</h2>
          <p>Press a colour to take it out of your palette. What already uses it keeps it.</p>
          <div className="colors">{prefs.palette.filter(c => !COLORS.includes(c)).map(c => <button key={c} style={paint(c)} title={c} aria-label={`Remove ${c}`} onClick={() => setPrefs({ palette: prefs.palette.filter(x => x !== c) })} />)}</div>
        </section>
      )}
      <section>
        <h2>Menu</h2>
        <p>Rename, hide and rearrange pages, and make your own groups.</p>
        <div className="row"><button className="secondary" onClick={() => setMenu(true)}>Edit the menu</button></div>
        {menu && <MenuEditor close={() => setMenu(false)} />}
      </section>
      <section>
        <h2>Your data</h2>
        {desk ? <VaultPart /> : <p>Everything you enter stays in this browser on this device. Clearing the browser’s site data erases it, so save a backup now and then.</p>}
        {unreadable > 0 && <p className="hint">{unreadable === 1 ? 'One entry' : `${unreadable} entries`} could not be read and {unreadable === 1 ? 'is' : 'are'} left out. Nothing was deleted, and a backup keeps {unreadable === 1 ? 'it' : 'them'} too.</p>}
        {desk && <><h3>Backup file</h3><p>One file with everything, to keep somewhere else or to load in the browser.</p></>}
        <div className="data-actions">
          <button className={desk ? 'secondary' : 'primary'} onClick={() => void saveBackup()}>Save a backup</button>
          <label className="file">Load a backup<input type="file" accept="application/json,.json" onChange={e => void load(e)} /></label>
        </div>
        <p className="hint">Loading merges the backup with what is here. When both have the same entry, the latest edit is kept.</p>
      </section>
      <section>
        <h2>About</h2>
        {desk && <VersionPart />}
        <p>YAGMI is free software under the AGPL-3.0 license. <a href="https://github.com/Nichelito/YAGMI">See the source code</a></p>
      </section>
    </div>
  )
}
