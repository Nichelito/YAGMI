import { expect, it, vi } from 'vitest'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelector: () => null })
const { clean, MENU, readMenu } = await import('./prefs')
const all = (m: ReturnType<typeof readMenu>) => m.items.flatMap(x => (typeof x === 'string' ? [x] : x.pages)).sort()

it('keeps a menu as it was arranged and adds what is new', () => {
  const m = readMenu({ items: ['dashboard', 'today', { id: 'structure', name: 'Structure', pages: ['goals', 'vision', 'habits'] }, { id: 'activity', name: 'Doing', pages: ['tasks', 'projects', 'calendar'] }], names: { tasks: 'To do' }, hidden: ['vision', 'today'] })
  expect(m.items.map(x => (typeof x === 'string' ? x : `${x.name}: ${x.pages.join()}`))).toEqual(['dashboard', 'today', 'Structure: goals,vision,habits', 'Doing: tasks,projects,calendar', 'Tools: notes,journal,timers'])
  expect(m).toMatchObject({ names: { tasks: 'To do' }, hidden: ['vision'] })
})
it('always holds every page once', () => {
  for (const raw of [null, 'x', { items: ['today', 'today', 'nope', { id: 'a', pages: ['tasks', 'settings', 'tasks'] }] }, { items: [{ id: 'one', name: 'All', pages: ['notes', 'habits'] }] }]) expect(all(readMenu(raw))).toEqual(all(MENU))
})
it('gives views from before anything could be pending the one that shows it, once', () => {
  const view = { id: 'mine', name: 'Mine', where: [], sort: [], group: null }, ids = (raw: unknown) => clean(raw).lists.tasks.views.map(v => v.id)
  expect(ids({ lists: { tasks: { views: [view] } } })).toEqual(['mine', 'pending'])
  expect(ids({ lists: { tasks: { views: [view] } }, timerTab: 'logs' })).toEqual(['mine'])
  expect([clean({ timerTab: 'x', ringEvery: -4 }).timerTab, clean({ ringEvery: -4 }).ringEvery]).toEqual(['stopwatch', 0])
})
