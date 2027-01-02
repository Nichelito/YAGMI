import { db } from './db'
import { END_SOUND, NO_SOUND, STEP_SOUND } from './logic'

// The sounds of timers and routines. All of them are made here, note by note, except for one's own.

interface Kit {
  pitch(step: number): number
  /** A pure tone: when, how loud, how long it takes to rise and to ring out. */
  tone(f: number, at: number, gain: number, rise: number, len: number): void
  /** Several tones above each other, as [times the pitch, how loud], the high ones gone first. */
  bell(f: number, at: number, gain: number, len: number, parts: readonly (readonly [number, number])[]): void
  /** Like a bell, but each part with its own length, rise and slow beating, which makes it sound like metal. */
  metal(f: number, gain: number, long: number, parts: readonly (readonly [ratio: number, gain: number, len: number, rise: number, beat: number])[]): void
  /** The moment something is hit. */
  hit(cut: number, gain: number, len: number): void
  wood(f: number, at: number, gain: number, len: number): void
  beep(f: number, at: number, gain: number, len: number): void
  whistle(at: number, len: number): void
  drum(at: number, gain: number): void
  air(at: number, len: number, from: number, to: number, peak: number): void
}
export interface Ringtone { id: string; name: string; kind: string; play: (k: Kit) => void; gain: number }
const BELL = [[1, 1], [2.76, 0.22]] as const, notes = (list: readonly (readonly [number, number])[], f: (step: number, at: number) => void) => list.forEach(([s, t]) => f(s, t))
export const KINDS = ['Gongs and calm sounds', 'Short signals', 'Little tunes', 'Clear and loud', 'For breathing']
export const RINGTONES: Ringtone[] = [
  { id: 'bowl', name: 'Singing bowl', kind: KINDS[0], gain: 1, play: k => { k.metal(220, 0.5, 1.9, [[1, 1, 9, 0.02, 0.7], [2.72, 0.5, 6, 0.01, 1.1], [5.1, 0.2, 3, 0.006, 1.6], [8.1, 0.08, 1.4, 0.004, 2]]); k.hit(900, 0.05, 0.06) } },
  { id: 'bell', name: 'Small bell bowl', kind: KINDS[0], gain: 1, play: k => { k.metal(432, 0.42, 1.8, [[1, 1, 6, 0.01, 0.9], [2.76, 0.38, 3.6, 0.006, 1.4], [5.3, 0.14, 1.8, 0.004, 2.1]]); k.hit(2200, 0.04, 0.04) } },
  { id: 'temple', name: 'Temple bell', kind: KINDS[0], gain: 1, play: k => { k.metal(262, 0.62, 1.9, [[0.5, 0.5, 8, 0.03, 0.4], [1, 0.8, 6.5, 0.01, 0.6], [1.19, 0.42, 5, 0.01, 0.8], [1.5, 0.25, 4, 0.008, 0.9], [2, 0.4, 3.4, 0.006, 1], [2.52, 0.16, 2.2, 0.005, 1.3], [3.01, 0.12, 1.6, 0.004, 1.5]]); k.hit(1600, 0.06, 0.05) } },
  { id: 'gong', name: 'Deep gong', kind: KINDS[0], gain: 1, play: k => { k.metal(98, 0.95, 1.6, [[1, 0.8, 10, 0.05, 0.35], [1.51, 0.6, 9, 0.12, 0.5], [2.03, 0.7, 8, 0.1, 0.6], [2.67, 0.5, 7, 0.22, 0.8], [3.42, 0.42, 6, 0.3, 1], [4.16, 0.34, 5, 0.38, 1.3], [5.43, 0.25, 4, 0.45, 1.7], [6.79, 0.16, 3, 0.5, 2.2], [8.6, 0.1, 2.4, 0.5, 2.7]]); k.hit(500, 0.16, 0.25) } },
  { id: 'chimes', name: 'Wind chimes', kind: KINDS[0], gain: 0.5, play: k => [7, 10, 9, 12, 8, 11, 7, 9].forEach((s, i) => k.bell(k.pitch(s + 5), i * 0.19 + (i % 3) * 0.07, 0.55 - 0.03 * i, 2.4, BELL)) },
  { id: 'swell', name: 'Morning swell', kind: KINDS[0], gain: 0.8, play: k => notes([[0, 0], [2, 0.5], [4, 1], [7, 1.6]], (s, t) => { for (const d of [-0.6, 0.6]) k.tone(k.pitch(s) + d, t, 0.3, 1.3, 3.4) }) },
  { id: 'tap', name: 'Wooden tap', kind: KINDS[1], gain: 1, play: k => k.metal(523, 0.5, 1, [[1, 1, 0.45, 0.004, 0], [4, 0.3, 0.12, 0.003, 0]]) },
  { id: 'up', name: 'Two notes up', kind: KINDS[1], gain: 1, play: k => { k.tone(523, 0, 0.4, 0.005, 0.35); k.tone(784.5, 0.14, 0.4, 0.005, 0.35) } },
  { id: 'down', name: 'Two notes down', kind: KINDS[1], gain: 1, play: k => { k.tone(784, 0, 0.4, 0.005, 0.35); k.tone(523, 0.14, 0.4, 0.005, 0.35) } },
  { id: 'small', name: 'Small gong', kind: KINDS[1], gain: 1, play: k => k.metal(330, 0.45, 1.8, [[1, 1, 1.3, 0.008, 1], [2.74, 0.35, 0.7, 0.005, 1.5], [5.2, 0.1, 0.3, 0.004, 2]]) },
  { id: 'marimba', name: 'Marimba tune', kind: KINDS[2], gain: 0.5, play: k => notes([[0, 0], [2, 0.16], [4, 0.32], [2, 0.56], [5, 0.72], [7, 0.96]], (s, t) => k.wood(k.pitch(s + 5), t, 0.6, 0.55)) },
  { id: 'box', name: 'Music box', kind: KINDS[2], gain: 0.5, play: k => [7, 9, 11, 9, 12, 11, 9, 7].forEach((s, i) => k.bell(k.pitch(s + 5), i * 0.24, 0.5, 1.3, [[1, 1], [4.1, 0.18], [6.2, 0.06]])) },
  { id: 'harp', name: 'Harp', kind: KINDS[2], gain: 0.5, play: k => { for (let i = 0; i < 11; i++) k.bell(k.pitch(i), i * 0.075, 0.3 + 0.02 * i, 1.9, [[1, 1], [2, 0.35], [3, 0.12]]) } },
  { id: 'watch', name: 'Digital watch', kind: KINDS[3], gain: 0.48, play: k => { for (const t of [0, 0.14, 0.28, 0.42, 1, 1.14, 1.28, 1.42]) k.beep(1976, t, 0.5, 0.07) } },
  { id: 'alarm', name: 'Alarm clock', kind: KINDS[3], gain: 0.62, play: k => { for (let i = 0; i < 44; i++) k.bell(i % 2 ? 1480 : 1660, i * 0.042, 0.5, 0.22, [[1, 1], [2.4, 0.5], [3.9, 0.25]]) } },
  { id: 'boxing', name: 'Boxing bell', kind: KINDS[3], gain: 0.42, play: k => { for (const t of [0, 0.3, 0.6]) k.bell(830, t, 0.7, t === 0.6 ? 2.6 : 1.1, [[1, 1], [1.51, 0.5], [2.37, 0.55], [3.1, 0.3], [4.3, 0.18]]) } },
  { id: 'whistle', name: 'Whistle', kind: KINDS[3], gain: 0.34, play: k => { k.whistle(0, 0.18); k.whistle(0.27, 0.5) } },
  { id: 'drum', name: 'Drum', kind: KINDS[3], gain: 0.9, play: k => { k.drum(0, 1); k.drum(0.34, 0.55); k.drum(0.5, 0.75) } },
  { id: 'in', name: 'Breathe in', kind: KINDS[4], gain: 0.85, play: k => k.air(0, 2, 350, 1900, 0.75) },
  { id: 'out', name: 'Breathe out', kind: KINDS[4], gain: 0.95, play: k => k.air(0, 2, 1700, 260, 0.2) },
]

const SCALE = [0, 2, 4, 7, 9]
/** The instruments, playing into `out` from the time `t0` on. */
function kit(ctx: BaseAudioContext, out: AudioNode, t0: number): Kit {
  const env = (t: number, g: number, rise: number, len: number) => {
    const a = ctx.createGain()
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + rise); a.gain.exponentialRampToValueAtTime(0.0001, t + rise + len)
    a.connect(out)
    return a
  }
  const osc = (type: OscillatorType, f: number, t: number, end: number, to: AudioNode | AudioParam) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to as AudioNode); o.start(t); o.stop(end); return o }
  const noise = (t: number, len: number, filter: BiquadFilterType, cut: number, to: AudioNode) => {
    const n = Math.ceil(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), s = ctx.createBufferSource(), q = ctx.createBiquadFilter()
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    s.buffer = b; q.type = filter; q.frequency.setValueAtTime(cut, t)
    s.connect(q).connect(to); s.start(t)
    return q
  }
  const tone: Kit['tone'] = (f, at, g, rise, len) => void osc('sine', f, t0 + at, t0 + at + rise + len + 0.05, env(t0 + at, g, rise, len))
  /** On and off without a click. */
  const gate = (t: number, g: number, len: number, rise: number, fall: number) => { const a = ctx.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + rise); a.gain.setValueAtTime(g, t + len - fall); a.gain.linearRampToValueAtTime(0, t + len); return a }
  return {
    pitch: s => 261.63 * 2 ** ((SCALE[s % 5] + 12 * Math.floor(s / 5)) / 12), tone,
    bell: (f, at, g, len, parts) => parts.forEach(([r, l], i) => tone(f * r, at, g * l, 0.004, len / (1 + i * 0.6))),
    metal(f, gain, long, parts) {
      const sum = parts.reduce((s, p) => s + p[1], 0)
      for (const [r, g, len, rise, beat] of parts) { const l = (gain * g) / sum; if (beat) { tone(f * r - beat / 2, 0, l * 0.58, rise, len * long); tone(f * r + beat / 2, 0, l * 0.42, rise, len * long) } else tone(f * r, 0, l, rise, len * long) }
    },
    hit: (cut, g, len) => void noise(t0, len, 'lowpass', cut, env(t0, g, 0.001, len)),
    wood: (f, at, g, len) => { tone(f, at, g, 0.005, len); tone(f * 4, at, g * 0.3, 0.003, len * 0.25) },
    beep(f, at, g, len) { const t = t0 + at, a = gate(t, g, len, 0.004, 0.008), q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 5000; a.connect(q).connect(out); osc('square', f, t, t + len + 0.01, a) },
    whistle(at, len) { const t = t0 + at, a = gate(t, 0.5, len, 0.02, 0.04); a.connect(out); for (const f of [2350, 2780]) { const o = osc('sine', f, t, t + len + 0.02, a), m = ctx.createGain(); m.gain.value = 130; osc('sine', 34, t, t + len + 0.02, m); m.connect(o.frequency) } },
    drum(at, g) { const t = t0 + at; osc('triangle', 190, t, t + 1, env(t, g * 0.7, 0.004, 0.8)).frequency.exponentialRampToValueAtTime(72, t + 0.16); noise(t, 0.08, 'lowpass', 1400, env(t, g * 0.35, 0.002, 0.07)) },
    air(at, len, from, to, peak) { const t = t0 + at, a = ctx.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + len * peak); a.gain.linearRampToValueAtTime(0, t + len); a.connect(out); const q = noise(t, len, 'bandpass', from, a); q.Q.value = 1.1; q.frequency.exponentialRampToValueAtTime(to, t + len) },
  }
}

// ---- Playing ----

let ctx: AudioContext | undefined, playing: GainNode | null = null
/** Sounds are allowed from the first press on. Every start of a clock is one. */
export function wakeSound() { try { ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume() } catch { /* no audio available */ } }
const decoded = new Map<string, AudioBuffer>()
/** One's own sound, or null if it is gone. */
async function own(id: string): Promise<AudioBuffer | null> {
  const had = decoded.get(id)
  if (had) return had
  const s = await db.sounds.get(id)
  if (!s || s.deleted || !s.data) return null
  const bytes = Uint8Array.from(atob(s.data.slice(s.data.indexOf(',') + 1)), c => c.charCodeAt(0)), b = await ctx!.decodeAudioData(bytes.buffer)
  decoded.set(id, b)
  return b
}
/** Ends what is playing, without a click. */
export function stopSound() {
  if (!playing || !ctx) return
  const g = playing
  playing = null
  g.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
  setTimeout(() => g.disconnect(), 300)
}
/** Plays a sound instead of the one before. An empty id, and one that is gone, stand for the standard one. Gives the length of one's own, in milliseconds. */
export async function playSound(id: string, standard = STEP_SOUND): Promise<number> {
  if (id === NO_SOUND) return 0
  wakeSound()
  if (!ctx) return 0
  const made = RINGTONES.find(r => r.id === (id || standard))
  const buffer = made ? null : await own(id).catch(() => null), tone = made ?? (buffer ? null : RINGTONES.find(r => r.id === standard) ?? RINGTONES.find(r => r.id === END_SOUND)!)
  // Not allowed yet, because nothing was pressed since the page was opened. Later would be too late.
  if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 300))])
  if (ctx.state !== 'running') return 0
  stopSound()
  const out = (playing = ctx.createGain())
  out.connect(ctx.destination)
  if (tone) { out.gain.value = tone.gain; tone.play(kit(ctx, out, ctx.currentTime + 0.02)) }
  else { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(out); s.start() }
  return (buffer?.duration ?? 0) * 1000
}

// ---- Ringing ----

const AGAIN = 6000, LONGEST = 5 * 60_000
let ringing: { id: string; from: number; last: number; every: number } | null = null
/** Starts over after some seconds, but never in the middle of one's own sound. */
const sound = (r: NonNullable<typeof ringing>) => void playSound(r.id, END_SOUND).then(ms => { r.every = Math.max(AGAIN, ms + 1000) })
/** Rings until `hush`, but not longer than five minutes. `keepRinging` has to be called every now and then. */
export function ring(id: string, now: number) { ringing = { id, from: now, last: now, every: AGAIN }; sound(ringing) }
export function keepRinging(now: number) {
  if (!ringing) return
  if (now - ringing.from > LONGEST) ringing = null
  else if (now - ringing.last >= ringing.every) { ringing.last = now; sound(ringing) }
}
export const isRinging = () => !!ringing
export function hush() { if (!ringing) return; ringing = null; stopSound() }
