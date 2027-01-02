import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addSound, db, deleteSound } from './db'
import { NO_SOUND } from './logic'
import { useApp } from './app-context'
import { cut, LARGEST_FILE, LONGEST, pack, readSound, secondsOf } from './ringtone'
import { KINDS, playSound, RINGTONES, stopSound } from './sounds'
import { Chevron, LineField, Pop, Sign, type Option } from './ui'
import { spotOf, type Spot } from './app-context'

/** One's own sounds, without what is in them. */
const useOwn = () => useLiveQuery(() => db.sounds.filter(s => !s.deleted).toArray().then(all => all.map(({ id, name }) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id)))) ?? []
const clockish = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** A file on its way to becoming a ringtone: its name, and which part of it. */
function Cutter({ file, onDone }: { file: File; onDone: (id: string | null) => void }) {
  const [sound, setSound] = useState<Float32Array | null>(null), [from, setFrom] = useState(0), [name, setName] = useState(file.name.replace(/\.[^.]+$/, '').slice(0, 40)), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), heard = useRef<{ ctx: AudioContext; node: AudioBufferSourceNode } | null>(null)
  useEffect(() => { readSound(file).then(s => (secondsOf(s) < 0.05 ? setProblem('There is nothing to hear in this file.') : setSound(s)), () => setProblem('This file can’t be read as a sound. MP3, WAV, OGG, M4A and FLAC usually work.')) }, [file])
  const quiet = () => { heard.current?.node.stop(); void heard.current?.ctx.close(); heard.current = null }
  useEffect(() => quiet, [])
  const listen = () => {
    quiet(); stopSound()
    const part = cut(sound!, from), ctx = new AudioContext(), b = ctx.createBuffer(1, part.length, 48_000), node = ctx.createBufferSource()
    b.copyToChannel(part as Float32Array<ArrayBuffer>, 0); node.buffer = b; node.connect(ctx.destination); node.start()
    heard.current = { ctx, node }
  }
  const keep = async () => { setBusy(true); quiet(); try { onDone(await addSound(name.trim() || 'My sound', await pack(cut(sound!, from)))) } catch { setBusy(false); setProblem('That could not be saved. Your device may be out of space.') } }
  const long = sound ? secondsOf(sound) : 0
  return (
    <div className="cutter">
      <p className="list-group">Your own sound</p>
      {problem ? <p className="problem">{problem}</p> : !sound ? <p className="hint">Reading it…</p> : (
        <>
          <LineField aria-label="Name of the sound" value={name} maxLength={40} onChange={e => setName(e.target.value)} />
          {long > LONGEST + 0.5 && <label className="hint">It is {clockish(long)} long. Choose the {LONGEST} seconds to keep: from {clockish(from)} to {clockish(Math.min(long, from + LONGEST))}<input type="range" className="cut-from" min={0} max={Math.floor(long - LONGEST)} step={1} value={from} aria-label="Where it starts" onChange={e => { setFrom(Number(e.target.value)); quiet() }} /></label>}
        </>
      )}
      <div className="row"><button type="button" className="quiet" onClick={() => { quiet(); onDone(null) }}>Cancel</button>{sound && !problem && <><button type="button" className="secondary" onClick={listen}>Listen</button><button type="button" className="primary" disabled={busy} onClick={() => void keep()}>{busy ? 'Saving…' : 'Keep it'}</button></>}</div>
    </div>
  )
}
function Library({ value, standard, onPick }: { value: string; standard?: string; onPick: (id: string) => void }) {
  const { sure, notify } = useApp(), own = useOwn(), [file, setFile] = useState<File | null>(null), [problem, setProblem] = useState('')
  useEffect(() => stopSound, [])
  const pick = (id: string) => { onPick(id); void playSound(id) }
  const choose = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > LARGEST_FILE) setProblem('This file is larger than 25 MB. Take a shorter one.'); else { setProblem(''); setFile(f) } }
  if (file) return <Cutter file={file} onDone={id => { setFile(null); if (id) pick(id) }} />
  const row = (o: Option) => <button type="button" key={o.id || 'standard'} aria-pressed={o.id === value} data-autofocus={o.id === value || undefined} onClick={() => pick(o.id)}>{o.name}</button>
  return (
    <>
      {standard && row({ id: '', name: `Standard (${standard})` })}{row({ id: NO_SOUND, name: 'No sound' })}
      {own.length > 0 && <><p className="list-group">Your own</p>{own.map(s => <div key={s.id} className="own-sound">{row(s)}<Sign sign="trash" name={`Delete ${s.name}`} red onClick={() => sure({ title: `Delete “${s.name}” for good?`, text: 'Where it was used, the standard sound takes its place.', yes: 'Delete for good', run: () => { void deleteSound(s.id); if (value === s.id) onPick(standard ? '' : 'bowl'); notify({ text: `“${s.name}” is gone for good` }) } })} /></div>)}</>}
      {KINDS.map(k => <div key={k}><p className="list-group">{k}</p>{RINGTONES.filter(r => r.kind === k).map(row)}</div>)}
      <label className="file add-sound"><input type="file" accept="audio/*" onChange={choose} />+ Add your own</label>
      {problem && <p className="problem">{problem}</p>}
    </>
  )
}
/** Chooses a sound. Each one plays when it is pressed. With `standard`, that one can be left to the app. */
export function SoundPick({ value, standard, label, onPick }: { value: string; standard?: string; label: string; onPick: (id: string) => void }) {
  const own = useOwn(), [at, setAt] = useState<Spot | null>(null), was = useRef(false), name = value === NO_SOUND ? 'No sound' : (RINGTONES.find(r => r.id === value)?.name ?? own.find(s => s.id === value)?.name ?? (standard ? 'Standard' : 'Singing bowl'))
  return (
    <>
      <button type="button" className={`pick ${value ? 'chosen' : ''}`} aria-label={`${label}: ${name}`} aria-expanded={!!at} onPointerDown={() => { was.current = !!at }} onClick={e => { setAt(was.current ? null : spotOf(e.currentTarget)); was.current = false }}><span>🔔 {name}</span><Chevron /></button>
      {at && <Pop at={at} onClose={() => setAt(null)} className="list sound-pop" label={label}><Library value={value} standard={standard && (RINGTONES.find(r => r.id === standard)?.name ?? standard)} onPick={onPick} /></Pop>}
    </>
  )
}
