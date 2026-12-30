import confetti from 'canvas-confetti'

const read = (k: string) => { try { return localStorage.getItem(k) !== 'off' } catch { return true } }
const write = (k: string, on: boolean) => { try { localStorage.setItem(k, on ? 'on' : 'off') } catch { /* private mode */ } }
export const prefs = { sound: read('yagmi-sound'), motion: read('yagmi-motion') }
export function setPref(k: 'sound' | 'motion', on: boolean) {
  prefs[k] = on
  write(`yagmi-${k}`, on)
  applyMotion()
}
export const applyMotion = () => { document.documentElement.dataset.motion = prefs.motion ? 'on' : 'off' }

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

export const playDone = (alreadyDone: number) => pluck(pitch(Math.min(alreadyDone, 14)))
export const playUndo = () => pluck(196, 0, 0.12, 0.2)
export function celebrate() {
  [0, 2, 3, 5, 7].forEach((s, i) => pluck(pitch(s), 0.16 + i * 0.09, 0.2, 0.9))
  if (prefs.motion)
    void confetti({ particleCount: 130, spread: 100, startVelocity: 42, origin: { y: 0.35 }, disableForReducedMotion: true,
      colors: ['#2F5BEA', '#C2500A', '#0F8060', '#C8307F', '#FFC72E', '#7A3FE0'] })
}
