import { db } from './db'
import { desk } from './desktop'

const HOUR = 3_600_000
/** The newer version of the Linux app, once it is known. */
export let newVersion = desk?.update ?? null
/** Installs the new version of the Linux app, and says how it goes. Without a way to do that here, the browser downloads it. */
export async function installUpdate(say: (text: string, done?: boolean) => void) {
  let busy = true
  // The last step can come in after the answer.
  desk!.onProgress(({ step, share }) => busy && say(step === 'download' ? `Downloading the new version… ${Math.round(share * 100)}%` : step === 'check' ? 'Checking it…' : step === 'install' ? 'Type your password in the window that opens, to install it.' : 'Installed. YAGMI starts again…'))
  say('Downloading the new version…')
  const how = await desk!.install().catch(() => 'by hand' as const)
  if (how !== 'restarting') busy = false
  if (how === 'cancelled') say('Nothing was installed. You can update any time in Settings.', true)
  if (how === 'by hand') { void desk!.download(); say('That did not work from here, so the download opens in your browser. Open the file to install it, then start YAGMI again.', true) }
}
/**
 * Tells when a newer version of the app is there, so that a page left open can be reloaded. An older version must not
 * go on writing once a newer one has changed the data.
 */
export function watchUpdates(say: (version: string) => void) {
  const tell = () => say('')
  if (desk) { if (newVersion) say(newVersion.version); return desk.onUpdate(u => { newVersion = u; say(u.version) }) }
  db.on('versionchange', () => { db.close(); tell(); return false })
  const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined
  if (!worker) return
  let running = !!worker.controller, looked = Date.now()
  // The first one only makes the app work offline. Any later one is an update.
  worker.addEventListener('controllerchange', () => { if (running) tell(); running = true })
  const look = () => {
    if (document.hidden || Date.now() - looked < HOUR) return
    looked = Date.now()
    void worker.getRegistration().then(r => r?.update()).catch(() => { /* offline */ })
  }
  document.addEventListener('visibilitychange', look)
  setInterval(look, HOUR / 4)
}
