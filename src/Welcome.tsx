import { useState, type FormEvent } from 'react'
import { saveProfile } from './db'
import { useApp } from './app-context'
import { setPrefs, usePrefs } from './prefs'
import { LineField, TextField } from './ui'

/** The first thing the app asks for. It can be skipped, and is never shown again after that. */
export function Welcome() {
  const { profile } = useApp().data, { welcomed } = usePrefs()
  const [name, setName] = useState(''), [statement, setStatement] = useState('')
  if (welcomed || profile) return null
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim() || statement.trim()) void saveProfile(null, { name: name.trim(), statement: statement.trim() }); setPrefs({ welcomed: true }) }
  return (
    <dialog className="welcome" ref={el => { if (el && !el.open) el.showModal() }} aria-label="Welcome" onCancel={e => { e.preventDefault(); setPrefs({ welcomed: true }) }}>
      <form onSubmit={submit}>
        <h2>You are gonna make it.</h2>
        <label className="field">What should I call you?<LineField autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Bruce" /></label>
        <label className="field">Your life statement<TextField rows={5} value={statement} onChange={e => setStatement(e.target.value)} maxLength={1200} placeholder={`I${name.trim() ? `, ${name.trim()},` : ''} will … In return I will give … By … I will have …`} /></label>
        <p className="hint">Who you will be, what you will give for it, and by when. Write it for yourself: it stays on this device, and you can change it any time under Vision.</p>
        <div className="dialog-actions"><button type="button" className="quiet" onClick={() => setPrefs({ welcomed: true })}>Later</button><button className="primary" disabled={!name.trim() && !statement.trim()}>Start</button></div>
      </form>
    </dialog>
  )
}
