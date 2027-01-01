import { useEffect, useRef, useState } from 'react'
import { useApp } from './app-context'
import { desk } from './desktop'
import { installUpdate, newVersion } from './update'
import { goBackTo, goTo } from './vault'
import { Pick } from './ui'
import { copyName } from './VaultStart'

/** Where the vault is, and the way back to how it was. */
export function VaultPart() {
  const { dir } = desk!.vault!, [copies, setCopies] = useState<string[]>([]), [back, setBack] = useState<string | null>(null), ask = useRef<HTMLDialogElement>(null)
  useEffect(() => { void desk!.listCopies().then(setCopies) }, [])
  useEffect(() => { if (back) ask.current!.showModal() }, [back])
  return (
    <>
      <p>Everything you enter is saved right away in your vault, a folder on this computer. Your notes and journal are also in there as text files that any program can open, in the folders “notes” and “journal”.</p>
      <p className="path">{dir}</p>
      <div className="row"><button className="primary" onClick={() => void desk!.showFolder()}>Show the folder</button><button className="secondary" onClick={() => void goTo(null)}>Other vaults…</button></div>
      <h3>Dated copies</h3>
      <p>On every day that you use it, YAGMI first makes a copy in the same folder. It keeps the last two weeks, and one for every month.</p>
      <div className="row">{copies.length > 0 && <Pick label="Go back to a copy" action none="Go back to…" value={null} options={copies.map(c => ({ id: c, name: copyName(c) }))} onPick={setBack} />}</div>
      {back && (
        <dialog ref={ask} className="ask" aria-label="Go back?" onCancel={e => { e.preventDefault(); setBack(null) }}>
          <h2>Go back?</h2>
          <p><strong>{copyName(back)}</strong></p>
          <p>What you did since then goes. A copy of how it is now is kept, so you can return.</p>
          <div className="dialog-actions"><button className="secondary" autoFocus onClick={() => setBack(null)}>Cancel</button><button className="primary" onClick={() => void goBackTo(back)}>Go back</button></div>
        </dialog>
      )}
    </>
  )
}
export function VersionPart() {
  const { notify } = useApp(), [found, setFound] = useState(newVersion)
  const look = () => void desk!.lookForUpdate().then(u => { setFound(u); if (!u) notify({ text: 'You have the latest version.' }) }, () => notify({ text: 'YAGMI could not look for a new version. Are you online?' }))
  return (
    <>
      <p>Version {desk!.version}. A few times a day, YAGMI asks GitHub if there is a newer one. Nothing about you or your data is sent.</p>
      <div className="row">{found ? <button className="primary" onClick={() => void installUpdate((text, done) => notify({ text, keep: true, busy: !done }))}>Update to YAGMI {found.version}</button> : <button className="secondary" onClick={look}>Look for a new version</button>}</div>
    </>
  )
}
