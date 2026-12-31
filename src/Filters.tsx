import { lookOf, type Data, visionOf } from './logic'
import { useApp } from './app-context'
import { FILTER, setPrefs, usePrefs, type Filter, type Page } from './prefs'
import { AreaPick, Pick, type Option } from './ui'

type Item = Parameters<typeof lookOf>[1] & { doneDay: string | null }
const goalOf = (data: Data, x: Item): string | null => (x.projectId ? (data.tasks.find(t => t.id === x.projectId)?.goalId ?? null) : (x.goalId ?? null))
/** Does an item pass? Something linked to a goal also belongs to that goal's vision. */
export function passes(data: Data, x: Item & { id: string }, f: Filter): boolean {
  if (!f.done && x.doneDay) return false
  if (f.area && lookOf(data, x).areaId !== f.area) return false
  if (f.link?.startsWith('v:')) return visionOf(data, x)?.id === f.link.slice(2)
  return !f.link || goalOf(data, x) === f.link.slice(2)
}
export const useFilter = (page: Page): [Filter, (c: Partial<Filter>) => void] => {
  const { filters } = usePrefs(), f = { ...FILTER, ...filters[page] }
  return [f, c => setPrefs({ filters: { ...filters, [page]: { ...f, ...c } } })]
}
export function Filters({ page, goals = true, finished }: { page: Page; goals?: boolean; finished: string }) {
  const { data } = useApp(), [f, set] = useFilter(page)
  const links: Option[] = [...data.visions.map(v => ({ id: `v:${v.id}`, name: v.name, icon: v.icon, group: 'Visions' })), ...(goals ? data.goals.map(g => ({ id: `g:${g.id}`, name: g.name, icon: g.icon || '🎯', group: 'Goals' })) : [])]
  return (
    <div className="filters" role="group" aria-label="Filters">
      <AreaPick value={f.area} none="All areas" onPick={area => set({ area })} />
      {links.length > 0 && <Pick label={goals ? 'Vision or goal' : 'Vision'} none={goals ? 'All visions and goals' : 'All visions'} value={f.link} options={links} onPick={link => set({ link })} />}
      <button className="toggle" aria-pressed={f.done} onClick={() => set({ done: !f.done })}>{finished}</button>
      {(f.area || f.link) && <button className="quiet" onClick={() => set({ area: null, link: null })}>Clear</button>}
    </div>
  )
}
