import confetti from 'canvas-confetti'
import type { Level } from './logic'
import { getPrefs } from './prefs'

const moving = () => getPrefs().motion && !matchMedia('(prefers-reduced-motion: reduce)').matches

let ctx: AudioContext | undefined
// Major pentatonic: any order of notes sounds good, and each finished item climbs one step.
const SCALE = [0, 2, 4, 7, 9]
const pitch = (step: number) => 261.63 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12)

function pluck(freq: number, at = 0, gain = 0.22, length = 0.5) {
  if (!getPrefs().sound) return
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

/** Two short bursts of a low, rattling tone. */
export function playCroak(delay = 0) {
  if (!getPrefs().sound) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    for (const [at, from, to, length] of [[0, 120, 165, 0.16], [0.22, 135, 210, 0.24]]) {
      const t = ctx.currentTime + delay + at, tone = ctx.createOscillator(), rattle = ctx.createOscillator(), depth = ctx.createGain(), throat = ctx.createBiquadFilter(), amp = ctx.createGain()
      tone.type = 'sawtooth'
      tone.frequency.setValueAtTime(from, t); tone.frequency.linearRampToValueAtTime(to, t + length)
      rattle.type = 'square'; rattle.frequency.value = 38
      throat.type = 'bandpass'; throat.Q.value = 3.2
      throat.frequency.setValueAtTime(620, t); throat.frequency.linearRampToValueAtTime(1250, t + length)
      amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(0.3, t + 0.02); amp.gain.exponentialRampToValueAtTime(0.0001, t + length)
      const pulse = ctx.createGain()
      pulse.gain.value = 0.55; depth.gain.value = 0.45
      rattle.connect(depth).connect(pulse.gain)
      tone.connect(throat).connect(pulse).connect(amp).connect(ctx.destination)
      for (const o of [tone, rattle]) { o.start(t); o.stop(t + length + 0.05) }
    }
  } catch { /* no audio available */ }
}
/** The one thing of the day is done: it rains frogs. */
export function frogRain(from: Element, delay = 0) {
  playCroak(delay + 0.15)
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
