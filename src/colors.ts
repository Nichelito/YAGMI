import type { CSSProperties } from 'react'

const parts = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
const light = (hex: string) => { const [r, g, b] = parts(hex).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
/** The variables a coloured element works with: the colour and a text colour that can be read on it. */
export const paint = (color: string) => ({ '--c': color, '--on': light(color) > 0.3 ? '#12142f' : '#ffffff' }) as CSSProperties

/** Reads #abc, abcdef or #ABCDEF. */
export function readHex(text: string): string | null {
  const t = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(t)) return `#${[...t].map(c => c + c).join('')}`
  return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : null
}
export interface Hsv { h: number; s: number; v: number }
export function toHsv(hex: string): Hsv {
  const [r, g, b] = parts(hex), v = Math.max(r, g, b), d = v - Math.min(r, g, b)
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: v ? d / v : 0, v }
}
export function fromHsv({ h, s, v }: Hsv): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)) }
  return `#${[f(5), f(3), f(1)].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`
}
