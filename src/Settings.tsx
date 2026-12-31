import { useState, type ChangeEvent, type FormEvent } from 'react'
import { addArea, editArea, exportBackup, importBackup } from './db'
import { barMode, playDone, prefs, setBarMode, setPref } from './feedback'
import { dayKey, type Area } from './logic'
import { EmojiPicker } from './EmojiPicker'
import { Choice } from './ui'
import { useApp } from './app-context'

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
    void addArea(name.trim(), icon, Math.max(-1, ...areas.map(a => a.order)) + 1)
    setName(''); setIcon('⭐')
  }
  return (
    <section>
      <h2>Areas of life</h2>
      <p>Habits, tasks, projects and goals can each belong to one. Rename them or add your own.</p>
      <ul className="areas">{areas.map(a => <AreaRow key={a.id} area={a} />)}</ul>
      <form className="areas-new" onSubmit={submit}>
        <EmojiPicker value={icon} onPick={setIcon} label="Icon of the new area" />
        <input className="text" aria-label="New area" placeholder="Family" value={name} maxLength={30} onChange={e => setName(e.target.value)} />
        <button className="primary">Add area</button>
      </form>
    </section>
  )
}

export function Settings() {
  const { notify } = useApp()
  const [bar, setBar] = useState(barMode.value)
  const [sound, setSound] = useState(prefs.sound)
  const [motion, setMotion] = useState(prefs.motion)

  const save = async () => {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `yagmi-backup-${dayKey(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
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
      <Areas />
      <section>
        <h2>Progress bar</h2>
        <Choice label="Progress bar" value={bar} onPick={v => { setBarMode(v); setBar(v) }} options={[['all', 'Habits and tasks together'], ['habits', 'Only habits'], ['split', 'One bar for each']]} />
      </section>
      <section>
        <h2>Sound and animation</h2>
        <label className="switch"><input type="checkbox" checked={sound} onChange={e => { setPref('sound', e.target.checked); setSound(e.target.checked); playDone(4) }} />Sounds</label>
        <label className="switch"><input type="checkbox" checked={motion} onChange={e => { setPref('motion', e.target.checked); setMotion(e.target.checked) }} />Animations</label>
      </section>
      <section>
        <h2>Your data</h2>
        <p>Everything you enter stays in this browser on this device. Clearing the browser’s site data erases it, so save a backup now and then.</p>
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
