import { expect, it, vi } from 'vitest'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelector: () => null })
const { MENU, readMenu } = await import('./prefs')
const all = (m: ReturnType<typeof readMenu>) => m.items.flatMap(x => (typeof x === 'string' ? [x] : x.pages)).sort()

it('keeps a menu from an earlier version and adds what is new', () => {
  const m = readMenu({ top: ['dashboard', 'today', 'structure', 'activity'], activity: ['tasks', 'projects', 'calendar'], structure: ['goals', 'vision', 'habits'], names: { activity: 'Doing', tasks: 'To do' }, hidden: ['vision'] })
  expect(m.items.map(x => (typeof x === 'string' ? x : `${x.name}: ${x.pages.join()}`))).toEqual(['dashboard', 'today', 'Structure: goals,vision,habits', 'Doing: tasks,projects,calendar', 'Tools: notes'])
  expect(m).toMatchObject({ names: { tasks: 'To do' }, hidden: ['vision'] })
})
it('always holds every page once', () => {
  for (const raw of [null, 'x', { items: ['today', 'today', 'nope', { id: 'a', pages: ['tasks', 'settings', 'tasks'] }] }, { items: [{ id: 'one', name: 'All', pages: ['notes', 'habits'] }] }, { top: ['today', 'activity'], activity: ['tasks'], hidden: ['activity'], names: {} }]) expect(all(readMenu(raw))).toEqual(all(MENU))
})
