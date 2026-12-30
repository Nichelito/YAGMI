import { useState, type ChangeEvent } from 'react'
import { exportBackup, importBackup } from './db'
import { playDone, prefs, setPref } from './feedback'
import { dayKey } from './logic'
import type { Notice } from './App'

export function Settings({ notify }: { notify: (n: Notice) => void }) {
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
      <section>
        <h2>Feedback</h2>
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
        <p>YAGMI is free software under the GPL-3.0 license. <a href="https://github.com/Nichelito/YAGMI">See the source code</a></p>
      </section>
    </div>
  )
}
