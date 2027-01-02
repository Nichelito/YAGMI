// A steady beat for the clock. A browser slows down the timers of a page that isn't looked at, but not those of a worker.
const BEAT = 200
const listeners = new Set<(now: number) => void>()
let worker: Worker | null = null, timer: ReturnType<typeof setInterval> | undefined
const beat = () => { const now = Date.now(); for (const l of [...listeners]) l(now) }
function start() {
  try {
    worker = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${BEAT})`], { type: 'text/javascript' })))
    worker.onmessage = beat
    worker.onerror = () => { worker = null; timer ??= setInterval(beat, BEAT) }
  } catch { timer = setInterval(beat, BEAT) }
}
/** Calls back several times a second, until what it returns is called. */
export function onTick(f: (now: number) => void): () => void {
  listeners.add(f)
  if (!worker && !timer) start()
  return () => {
    listeners.delete(f)
    if (listeners.size) return
    worker?.terminate()
    clearInterval(timer)
    worker = null
    timer = undefined
  }
}
