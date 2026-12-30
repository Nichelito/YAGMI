import confetti from 'canvas-confetti'
import type { Level } from './logic'

const read = (k: string) => { try { return localStorage.getItem(k) !== 'off' } catch { return true } }
const write = (k: string, on: boolean) => { try { localStorage.setItem(k, on ? 'on' : 'off') } catch { /* private mode */ } }
export type BarMode = 'all' | 'habits' | 'split'
const readBar = (): BarMode => { try { const v = localStorage.getItem('yagmi-bar'); return v === 'habits' || v === 'split' ? v : 'all' } catch { return 'all' } }
export const barMode = { value: readBar() }
export function setBarMode(v: BarMode) { barMode.value = v; try { localStorage.setItem('yagmi-bar', v) } catch { /* private mode */ } }
export const prefs = { sound: read('yagmi-sound'), motion: read('yagmi-motion') }
export function setPref(k: 'sound' | 'motion', on: boolean) {
  prefs[k] = on
  write(`yagmi-${k}`, on)
  applyMotion()
}
export const applyMotion = () => { document.documentElement.dataset.motion = prefs.motion ? 'on' : 'off' }
const moving = () => prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches

let ctx: AudioContext | undefined
// Major pentatonic: any order of notes sounds good, and each finished item climbs one step.
const SCALE = [0, 2, 4, 7, 9]
const pitch = (step: number) => 261.63 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12)

function pluck(freq: number, at = 0, gain = 0.22, length = 0.5) {
  if (!prefs.sound) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime + at
    // A fundamental plus a short high partial gives a wooden, marimba-like tap.
    for (const [mult, vol, len] of [[1, gain, length], [4, gain * 0.3, length * 0.25]]) {
      const osc = ctx.createOscillator(), amp = ctx.createGain()
      osc.frequency.value = freq * mult
      amp.gain.setValueAtTime(0.0001, t)
      amp.gain.exponentialRampToValueAtTime(vol, t + 0.006)
      amp.gain.exponentialRampToValueAtTime(0.0001, t + len)
      osc.connect(amp).connect(ctx.destination)
      osc.start(t); osc.stop(t + len + 0.02)
    }
  } catch { /* no audio available */ }
}

const STEP = 0.085, LONGEST_RUN = 8, TOP = 14
let lastTick = 0
/**
 * Sound for finishing something, after `before` other things today. Ticks close together each play
 * the next note. After a pause, the climb so far is replayed up to the new note, so the last tick of
 * a day sounds like the end of a crescendo even hours after the first. Returns seconds until the new note.
 */
export function playDone(before: number, level: Level = 2): number {
  const inFlow = Date.now() - lastTick < 5000
  lastTick = Date.now()
  const top = Math.min(before, TOP)
  const run = inFlow ? 0 : Math.min(before, LONGEST_RUN - 1, top)
  for (let i = 0; i < run; i++) pluck(pitch(top - run + i), i * STEP, 0.07 + 0.09 * (i / run), 0.3)
  const at = run * STEP
  pluck(pitch(top), at, 0.24, 0.6)
  if (level === 3) [2, 4, 5].forEach((s, i) => pluck(pitch(top + s), at + 0.1 + i * 0.07, 0.15, 0.7))
  if (run && moving())
    document.querySelectorAll('.bar-fill').forEach(el =>
      el.animate(Array.from({ length: run * 2 + 1 }, (_, i) => ({ transform: i % 2 ? 'scaleY(1.22)' : 'none' })), { duration: run * STEP * 1000, easing: 'ease-out' }))
  return at
}
/** A quiet tap for progress that isn't enough yet. */
export const playStep = () => pluck(330, 0, 0.1, 0.25)
export const playUndo = () => pluck(196, 0, 0.12, 0.2)

const CHEERS: Record<Level, string[]> = { 0: [], 1: ['👍', '👏'], 2: ['👍', '🙌', '✨', '👏', '😎'], 3: ['🤩', '🚀', '🔥', '⚡', '🏆'] }
/** Emojis that float up from what was just pressed: more of them, and livelier, at higher levels. */
export function cheer(from: Element, level: Level, delay = 0, own = '') {
  if (!moving()) return
  const box = from.getBoundingClientRect(), pool = [...CHEERS[level]].sort(() => Math.random() - 0.5)
  const emojis = [...(own ? [own] : []), ...pool].slice(0, [0, 1, 3, 6][level])
  emojis.forEach((e, i) => {
    const el = document.createElement('span')
    el.className = 'float'
    el.textContent = e
    el.setAttribute('aria-hidden', 'true')
    el.style.left = `${box.left + box.width / 2}px`
    el.style.top = `${box.top + box.height / 3}px`
    document.body.append(el)
    const side = (i - (emojis.length - 1) / 2) * 34 + (Math.random() - 0.5) * 16, rise = 90 + Math.random() * 60, tilt = (Math.random() - 0.5) * 50
    const at = (x: number, y: number, s: number, r: number) => `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${s}) rotate(${r}deg)`
    el.animate([
      { transform: at(0, 0, 0.2, 0), opacity: 0 },
      { transform: at(side * 0.7, -rise * 0.5, 1.35, -tilt), opacity: 1, offset: 0.3 },
      { transform: at(side, -rise * 0.8, 1, tilt), opacity: 1, offset: 0.7 },
      { transform: at(side * 1.1, -rise, 0.9, tilt), opacity: 0 },
    ], { duration: 1150, delay: delay * 1000 + i * 50, easing: 'ease-out', fill: 'both' }).onfinish = () => el.remove()
  })
}

/** Everything planned for today is done. */
export function celebrate(delay: number) {
  [0, 2, 3, 5, 7].forEach((s, i) => pluck(pitch(s), delay + 0.16 + i * 0.09, 0.2, 0.9))
  if (!moving()) return
  setTimeout(() => {
    const shared = { spread: 100, startVelocity: 42, origin: { y: 0.35 }, disableForReducedMotion: true }
    void confetti({ ...shared, particleCount: 100, colors: ['#2F5BEA', '#C2500A', '#0F8060', '#C8307F', '#FFC72E', '#7A3FE0'] })
    const shapes = ['👍', '🎉', '🥳', '⭐'].map(text => confetti.shapeFromText({ text, scalar: 2.6 }))
    void confetti({ ...shared, particleCount: 24, scalar: 2.6, flat: true, shapes })
  }, delay * 1000)
}
