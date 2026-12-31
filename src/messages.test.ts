import { expect, it } from 'vitest'
import { lineFor, RANKS, rankOf } from './messages'

it('has ten different lines for each badge and trend', () => {
  const all = RANKS.flatMap(r => Object.values(r.lines))
  expect(all.map(l => l.length)).toEqual(Array(15).fill(10))
  expect(new Set(all.flat().map(l => (typeof l === 'string' ? l : l[0]))).size).toBe(150)
})
it('gives the badge for a score', () =>
  expect([0, 9.9, 10, 24, 25, 49, 50, 89.9, 90, 100].map(v => rankOf(v).name)).toEqual(['Hesitant', 'Hesitant', 'Initiator', 'Initiator', 'Builder', 'Builder', 'Relentless', 'Relentless', 'ON FIRE!', 'ON FIRE!']))
it('works with and without a name', () => {
  const texts = (name: string) => Array.from({ length: 10 }, (_, i) => lineFor(95, 'up', `2026-03-1${i}`, name).text)
  expect(texts('Bruce')).toContain('95. You are on fire, Bruce!')
  expect(texts('')).toContain('95. You are on fire!')
  expect(texts('').join()).not.toMatch(/[{}]/)
})
