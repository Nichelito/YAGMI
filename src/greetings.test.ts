import { expect, it } from 'vitest'
import { ALL_GREETINGS, newGreeting } from './greetings'

it('has more than thirty greetings that read well with and without a name', () => {
  expect(new Set(ALL_GREETINGS.map(g => g[0])).size).toBeGreaterThan(30)
  for (const [named, plain] of ALL_GREETINGS) { expect(named).toContain('Ann'); expect(plain).toMatch(/^[A-Z][^@]*[.!]$/); expect(plain).not.toMatch(/ [,.!]|,[.!]|^[,.]/) }
  expect(newGreeting()(' Bruce ')).toMatch(/Bruce/)
})
