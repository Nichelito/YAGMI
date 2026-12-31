import { db } from './db'
import { desk } from './desktop'

const HOUR = 3_600_000
/**
 * Tells when a newer version of the app is there, so that a page left open can be reloaded. An older version must not
 * go on writing once a newer one has changed the data.
 */
export function watchUpdates(say: (version: string) => void) {
  const tell = () => say('')
  if (desk) { if (desk.update) say(desk.update.version); return desk.onUpdate(u => say(u.version)) }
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
