import confetti from 'canvas-confetti'
import type { Level } from './logic'
import { getPrefs } from './prefs'

const moving = () => getPrefs().motion && !matchMedia('(prefers-reduced-motion: reduce)').matches

let ctx: AudioContext | undefined
/** How many sounds were played, so that a press that already has one doesn't get a second. */
let played = 0
const silent = () => { played++; return getPrefs().sound === 'none' }
// Major pentatonic: any order of notes sounds good, and each finished item climbs one step.
const SCALE = [0, 2, 4, 7, 9]
const pitch = (step: number) => 261.63 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12)

function pluck(freq: number, at = 0, gain = 0.22, length = 0.5) {
  if (silent()) return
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
    // An open window lies over the page, so its emojis have to be inside of it.
    ;(from.closest('dialog') ?? document.body).append(el)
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

/** A drop falling in water: a pure tone that shoots up while it fades. */
function plop(from: number, to: number, at: number, gain: number, length: number) {
  if (silent()) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime + at, tone = ctx.createOscillator(), amp = ctx.createGain()
    tone.frequency.setValueAtTime(from, t); tone.frequency.exponentialRampToValueAtTime(to, t + length)
    amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(gain, t + 0.008)
    amp.gain.setValueAtTime(gain, t + length * 0.35); amp.gain.exponentialRampToValueAtTime(0.0001, t + length)
    tone.connect(amp).connect(ctx.destination)
    tone.start(t); tone.stop(t + length + 0.02)
  } catch { /* no audio available */ }
}
/** The frog jumps in: two plops and a happy run. */
export function playFrog(delay = 0) {
  plop(260, 900, delay, 0.4, 0.13)
  plop(340, 1250, delay + 0.15, 0.34, 0.11);
  [5, 7, 8, 10].forEach((s, i) => pluck(pitch(s), delay + 0.32 + i * 0.1, 0.2, 0.7))
}
/** The one thing of the day is done: it rains frogs. */
export function frogRain(from: Element, delay = 0) {
  playFrog(delay + 0.15)
  if (!moving()) return
  const host = from.closest('dialog') ?? document.body
  for (let i = 0; i < 34; i++) {
    const el = document.createElement('span'), size = 1.2 + Math.random() * 1.9, turn = (Math.random() - 0.5) * 540, drift = (Math.random() - 0.5) * 120
    el.className = 'float'
    el.textContent = '🐸'
    el.setAttribute('aria-hidden', 'true')
    Object.assign(el.style, { left: `${Math.random() * 100}vw`, top: '-3rem', fontSize: `${size}rem` })
    host.append(el)
    el.animate([{ transform: 'none' }, { transform: `translate(${drift}px, calc(100vh + 6rem)) rotate(${turn}deg)` }], { duration: 1500 + Math.random() * 1300, delay: delay * 1000 + Math.random() * 1100, easing: 'cubic-bezier(.4, .05, .9, .7)', fill: 'both' }).onfinish = () => el.remove()
  }
}

// ---- The quiet sounds of the app itself: only with full sounds ----

export type Tap = 'menu' | 'press' | 'toggle' | 'create' | 'cancel' | 'open' | 'edit' | 'grab' | 'drop' | 'delete'
/** From which pitch to which, how loud and how long. Some have a second part. */
const TAPS: Record<Tap, [from: number, to: number, gain: number, length: number, at?: number][]> = {
  menu: [[440, 520, 0.05, 0.05]], press: [[560, 520, 0.035, 0.035]], toggle: [[620, 760, 0.04, 0.04]],
  create: [[523, 540, 0.055, 0.06], [784, 800, 0.05, 0.08, 0.06]], cancel: [[420, 300, 0.05, 0.08]],
  open: [[380, 620, 0.05, 0.08]], edit: [[520, 540, 0.045, 0.04], [690, 710, 0.045, 0.05, 0.05]],
  grab: [[260, 390, 0.06, 0.06]], drop: [[330, 190, 0.08, 0.09]], delete: [[250, 110, 0.1, 0.15]],
}
let tapped = 0
export function tap(kind: Tap) {
  if (getPrefs().sound !== 'full' || Date.now() - tapped < 60) return
  tapped = Date.now()
  for (const [from, to, gain, length, at = 0] of TAPS[kind]) plop(from, to, at, gain, length)
}
const openNow = () => document.querySelectorAll('dialog[open], .pop').length
const kindOf = (el: Element): Tap => {
  if (el.closest('.danger, .danger-quiet, .destroy')) return 'delete'
  if (el.closest('.top, .menu-list')) return 'menu'
  if (el.matches('.primary, .add, .first')) return 'create'
  if (el.matches('input, [aria-pressed]')) return 'toggle'
  return /^(cancel|close|not now)$/i.test(el.textContent?.trim() ?? '') ? 'cancel' : 'press'
}
/** Listens for every press in the app. What finishes something has its own sound, and then this stays quiet. */
export function listenForTaps() {
  const after = (kind: Tap) => {
    const before = played, open = openNow()
    // By then the press did what it does.
    setTimeout(() => { if (played === before) tap(kind === 'press' || kind === 'create' ? (openNow() > open ? 'open' : openNow() < open && kind === 'press' ? 'cancel' : kind) : kind) })
  }
  addEventListener('click', e => { const el = (e.target as Element).closest?.('button, a[href], summary, input[type=checkbox]'); if (el && e.detail >= 0) after(kindOf(el)) }, true)
  addEventListener('submit', () => after('create'), true)
}

/** One of the three evening entries is complete: a note, then three, then a whole run, each with more to see. */
export function playEvening(n: number, icon: string) {
  const notes = [[7], [0, 2, 4], [0, 2, 4, 5, 7, 9, 10, 12]][Math.min(n, 3) - 1]
  notes.forEach((s, i) => pluck(pitch(s), i * (n < 3 ? 0.13 : 0.085), i === notes.length - 1 ? 0.24 : 0.17, i === notes.length - 1 ? 1 : 0.5))
  if (n >= 3) [7, 9, 12].forEach(s => pluck(pitch(s), notes.length * 0.085 + 0.08, 0.12, 1.3))
  if (!moving()) return
  // It lies on top of everything, open windows too.
  const canvas = document.createElement('canvas')
  canvas.className = 'party'
  canvas.setAttribute('popover', 'manual')
  document.body.append(canvas)
  canvas.showPopover()
  const fire = confetti.create(canvas, { resize: true }), shape = (text: string) => confetti.shapeFromText({ text, scalar: 2.8 })
  const shared = { origin: { y: 0.4 }, disableForReducedMotion: true }, colors = ['#2F5BEA', '#C2500A', '#0F8060', '#C8307F', '#FFC72E', '#7A3FE0']
  void fire({ ...shared, particleCount: [7, 14, 22][Math.min(n, 3) - 1], spread: 60 + n * 20, startVelocity: 22 + n * 8, scalar: 2.8, flat: true, shapes: [shape(icon), ...(n > 1 ? [shape('✨')] : []), ...(n > 2 ? [shape('🎉'), shape('👑')] : [])] })
  if (n > 1) void fire({ ...shared, particleCount: 70, spread: 95, startVelocity: 40, colors })
  if (n > 2) for (const [i, x] of [0, 1, 0.5].entries()) setTimeout(() => void fire({ ...shared, particleCount: 90, spread: 80, startVelocity: 55, angle: [60, 120, 90][i], origin: { x, y: 0.7 }, colors }), 250 + i * 220)
  setTimeout(() => canvas.remove(), 6000)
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
