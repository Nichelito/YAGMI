// Turns a sound file into a ringtone: one part of it, in mono, as small as it can be.

export const LONGEST = 30, LARGEST_FILE = 25 * 1024 * 1024
const RATE = 48_000
/** Reads any sound the browser knows. Throws if it isn't one. */
export async function readSound(file: Blob): Promise<Float32Array> {
  const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer()), out = new Float32Array(b.length)
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / b.numberOfChannels }
  return out
}
export const secondsOf = (sound: Float32Array) => sound.length / RATE
/** The part that starts at a second, with soft ends and an even loudness. */
export function cut(sound: Float32Array, from: number): Float32Array {
  const out = sound.slice(Math.round(from * RATE), Math.round((from + LONGEST) * RATE)), soft = Math.min(RATE * 0.03, out.length / 4)
  let peak = 0
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  for (let i = 0; i < out.length; i++) out[i] *= (peak ? 0.8 / peak : 1) * Math.min(1, i / soft, (out.length - 1 - i) / soft)
  return out
}

const TABLE = Array.from({ length: 256 }, (_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0 })
/** One page of an Ogg file, which is what sound in the small Opus format is kept in. */
function page(packets: Uint8Array[], at: number, serial: number, no: number, flags: number): Uint8Array {
  const laces = packets.flatMap(p => [...Array<number>(Math.floor(p.length / 255)).fill(255), p.length % 255]), body = packets.reduce((n, p) => n + p.length, 0), out = new Uint8Array(27 + laces.length + body), v = new DataView(out.buffer)
  out.set([0x4f, 0x67, 0x67, 0x53, 0, flags])
  v.setUint32(6, at >>> 0, true); v.setUint32(10, Math.floor(at / 2 ** 32), true); v.setUint32(14, serial, true); v.setUint32(18, no, true)
  out[26] = laces.length
  out.set(laces, 27)
  let o = 27 + laces.length
  for (const p of packets) { out.set(p, o); o += p.length }
  let crc = 0
  for (const b of out) crc = ((crc << 8) ^ TABLE[((crc >>> 24) ^ b) & 0xff]) >>> 0
  v.setUint32(22, crc, true)
  return out
}
async function opus(sound: Float32Array): Promise<Blob | null> {
  const config = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 56_000 }
  if (typeof AudioEncoder === 'undefined' || !(await AudioEncoder.isConfigSupported(config).catch(() => null))?.supported) return null
  const packets: { data: Uint8Array; samples: number }[] = []
  let head: Uint8Array | null = null, failed: unknown = null
  const encoder = new AudioEncoder({
    output: (c, more) => { const data = new Uint8Array(c.byteLength); c.copyTo(data); packets.push({ data, samples: Math.round(((c.duration ?? 20_000) / 1e6) * RATE) }); const d = more?.decoderConfig?.description; if (d) head ??= new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : (d as ArrayBuffer).slice(0)) },
    error: e => { failed = e },
  })
  encoder.configure(config)
  const STEP = RATE / 10
  for (let i = 0; i < sound.length; i += STEP) { const part = sound.slice(i, i + STEP), a = new AudioData({ format: 'f32', sampleRate: RATE, numberOfFrames: part.length, numberOfChannels: 1, timestamp: (i / RATE) * 1e6, data: part }); encoder.encode(a); a.close() }
  await encoder.flush()
  encoder.close()
  if (failed || !packets.length) return null
  const text = (s: string) => [...s].map(c => c.charCodeAt(0))
  // How to read it: one channel, 312 samples to skip at the start, 48 kHz. Unless the encoder said so itself.
  head ??= new Uint8Array([...text('OpusHead'), 1, 1, 0x38, 0x01, 0x80, 0xbb, 0, 0, 0, 0, 0])
  const serial = 0x59414d49, pages = [page([head], 0, serial, 0, 2), page([new Uint8Array([...text('OpusTags'), 5, 0, 0, 0, ...text('YAGMI'), 0, 0, 0, 0])], 0, serial, 1, 0)]
  let at = 0
  for (let i = 0; i < packets.length; i += 40) { const some = packets.slice(i, i + 40); at += some.reduce((n, p) => n + p.samples, 0); pages.push(page(some.map(p => p.data), at, serial, pages.length, i + 40 >= packets.length ? 4 : 0)) }
  return new Blob(pages as BlobPart[], { type: 'audio/ogg' })
}
/** Larger, but every browser can make it: 16 bits at 24 kHz. */
function wav(sound: Float32Array): Blob {
  const n = Math.floor(sound.length / 2), v = new DataView(new ArrayBuffer(44 + n * 2)), text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE / 2, true); v.setUint32(28, RATE, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (sound[i * 2] + sound[i * 2 + 1]) / 2)) * 32767, true)
  return new Blob([v], { type: 'audio/wav' })
}
/** What is kept in the app. */
export async function pack(sound: Float32Array): Promise<string> {
  const blob = (await opus(sound).catch(() => null)) ?? wav(sound)
  return new Promise((done, bad) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = () => bad(r.error); r.readAsDataURL(blob) })
}
