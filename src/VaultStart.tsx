import { useState, type ChangeEvent, type FormEvent } from 'react'
import { desk, type VaultName } from './desktop'
import { DEFAULT_AREAS, longDate, parseBackup, TABLES, type Synced } from './logic'
import { clean } from './prefs'
import { LineField } from './ui'

const WHY: Record<string, string> = {
  missing: 'The folder isn’t there. Was it moved or renamed, or is a drive not connected? Nothing was changed.',
  newer: 'It was last used with a newer version of YAGMI. Update this one first. Nothing was changed.',
}
const CANNOT: Record<string, string> = {
  vault: 'There is already a vault with this name in that place. Open it, or choose another name.',
  taken: 'That folder has files with the same names as those of a vault. Choose another one.',
}
/** What a dated copy is called on screen. */
export function copyName(copy: string) {
  const [day, ...rest] = copy.split(' ')
  return rest.length ? `${longDate(day)}, ${rest.at(-1)!.slice(0, 5).replace('.', ':')}, before ${rest[1] === 'version' ? 'YAGMI was updated' : 'you went back'}` : `Start of ${longDate(day)}`
}
interface Backup { name: string; settings: string; tables: Record<string, Synced[]> }

/** The first thing the Linux app shows, and what it returns to when a vault can't be opened. */
export function VaultStart({ failed = false }: { failed?: boolean }) {
  const d = desk!, { problem } = d, [recent, setRecent] = useState(d.recent), [name, setName] = useState(d.recent.length ? '' : 'YAGMI'), [place, setPlace] = useState(d.documents)
  const [backup, setBackup] = useState<Backup | null>(null), [error, setError] = useState(''), [plain, setPlain] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const start = () => { location.hash = ''; location.reload() }
  const run = (work: () => Promise<unknown>) => async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try { await work() } catch (e) {
      const text = String((e as Error).message), code = /vault:([^:]+):/.exec(text)?.[1] ?? ''
      setError(CANNOT[code] ?? (/ENOSPC|EDQUOT/.test(text) ? 'The disk is full.' : /EACCES|EPERM|EROFS/.test(text) ? 'YAGMI is not allowed to write in that place. Choose another one, such as your home folder.' : 'That didn’t work. Try another place.'))
    }
    setBusy(false)
  }
  const make = (dir: string) => run(async () => {
    await d.create(dir, backup ?? { settings: null, tables: { areas: DEFAULT_AREAS } })
    start()
  })
  const open = (v: VaultName) => run(async () => { await d.open(v.dir); start() })
  const choose = run(async () => {
    setPlain(null)
    const dir = await d.pickFolder()
    if (!dir) return
    const kind = await d.kind(dir)
    if (kind === 'vault') { await d.open(dir); start() }
    else if (kind === 'taken') setError(CANNOT.taken)
    else setPlain(dir)
  })
  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target, file = input.files?.[0]
    if (!file) return
    setError('')
    try {
      const { tables, prefs } = parseBackup(await file.text())
      setBackup({ name: file.name, tables: Object.fromEntries(TABLES.map(t => [t, tables[t]])), settings: JSON.stringify({ ...clean(prefs), welcomed: true }) })
      if (!name) setName('YAGMI')
    } catch (err) { setError(err instanceof Error ? err.message : 'The backup could not be read.') }
    input.value = ''
  }
  const wanted = name.trim(), bad = /[/\\]|^\./.test(wanted)
  const submit = (e: FormEvent) => { e.preventDefault(); if (wanted && !bad) void make(`${place}/${wanted}`)() }
  return (
    <main className="vault-start">
      <h1>YAGMI</h1>
      {(problem || failed) && (
        <section className="card" role="alert">
          <h2>{problem ? `“${problem.name}” could not be opened` : 'Your vault could not be opened'}</h2>
          <p>{problem?.code === 'damaged' ? `The file ${problem.file} is damaged. Nothing was changed.${d.copies.length ? ' You can go back to a copy that YAGMI made. The damaged files are kept in the folder “copies”.' : ''}` : WHY[problem?.code ?? ''] ?? 'Something went wrong. Nothing was changed.'}</p>
          {problem && <p className="hint path">{problem.dir}</p>}
          <div className="row">
            <button className={d.copies.length ? 'secondary' : 'primary'} onClick={start}>Try again</button>
          </div>
          {d.copies.length > 0 && <p>Go back to:</p>}
          <div className="row">
            {problem?.code === 'damaged' && d.copies.slice(0, 5).map((c, i) => <button key={c} className={i ? 'secondary' : 'primary'} disabled={busy} onClick={() => void run(async () => { await d.goBack(c); start() })()}>{copyName(c)}</button>)}
          </div>
        </section>
      )}
      {recent.length > 0 && (
        <section className="card">
          <h2>Your vaults</h2>
          <ul className="vaults">{recent.map(v => (
            <li key={v.dir}><button onClick={() => void open(v)()}><strong>{v.name}</strong><span className="path">{v.dir}</span></button><button className="quiet" aria-label={`Take ${v.name} off this list`} title="Take it off this list. The folder stays." onClick={() => void d.forget(v.dir).then(setRecent)}>✕</button></li>
          ))}</ul>
        </section>
      )}
      <form className="card" onSubmit={submit}>
        <h2>{backup ? 'A new vault from your backup' : 'Create a vault'}</h2>
        <p>{backup ? <>With everything in {backup.name}. <button type="button" className="link" onClick={() => setBackup(null)}>Start empty instead</button></> : 'A vault is a folder on this computer that holds everything you enter. Only you have it.'}</p>
        <label className="field">Name<LineField value={name} maxLength={60} placeholder="YAGMI" onChange={e => setName(e.target.value)} /></label>
        <div className="field">Place<div className="row place"><span className="path">{place}/{wanted || '…'}</span><button type="button" className="secondary" onClick={() => void run(async () => { const dir = await d.pickFolder(); if (dir) setPlace(dir) })()}>Change…</button></div></div>
        {bad && <p className="problem">A name can’t have a / in it, or start with a dot.</p>}
        <div className="row"><button className="primary" disabled={!wanted || bad || busy}>Create</button>{!backup && <label className="file">Bring a backup from the browser<input type="file" accept="application/json,.json" onChange={e => void load(e)} /></label>}</div>
      </form>
      <section className="card">
        <h2>Open a folder as a vault</h2>
        {plain ? (
          <>
            <p>This folder isn’t a vault yet. Make it one? What is in it stays as it is.</p>
            <p className="path">{plain}</p>
            <div className="row"><button className="primary" disabled={busy} onClick={() => void make(plain)()}>Make it a vault</button><button className="secondary" onClick={() => setPlain(null)}>Cancel</button></div>
          </>
        ) : <div className="row"><button className="secondary" onClick={() => void choose()}>Choose a folder…</button></div>}
      </section>
      {error && <p className="problem" role="alert">{error}</p>}
      <p className="hint">YAGMI {d.version}</p>
    </main>
  )
}
