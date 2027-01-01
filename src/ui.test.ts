import { expect, it, vi } from 'vitest'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelector: () => null })
const { countdown } = await import('./ui')

it('counts down in long texts from 400, and in names from 20, redder and redder', () => {
  expect([countdown(799, 1200, 'text'), countdown(800, 1200, 'text'), countdown(990, 1200, 'text'), countdown(1180, 1200, 'text'), countdown(1300, 1200, 'text')]).toEqual([null, { left: 400, red: 0 }, { left: 210, red: 0.5 }, { left: 20, red: 1 }, { left: 0, red: 1 }])
  expect([countdown(0, 140, 'text'), countdown(60, 140, 'text')]).toEqual([{ left: 140, red: 0 }, { left: 80, red: 0.5 }])
  expect([countdown(179, 200, 'line'), countdown(180, 200, 'line'), countdown(200, 200, 'line')]).toEqual([null, { left: 20, red: 1 }, { left: 0, red: 1 }])
  // A very short name doesn't start out with a counter.
  expect([countdown(0, 20, 'line'), countdown(13, 20, 'line')]).toEqual([null, { left: 7, red: 1 }])
})
