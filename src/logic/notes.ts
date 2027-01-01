import { goalIcon, withId } from './plan'
import type { Data, Note, NoteLink } from './types'

export const NOTE_KINDS = ['own', 'tasks', 'projects', 'goals', 'habits', 'visions'] as const
export type NoteKind = (typeof NOTE_KINDS)[number]
/** What a note is on: what to call it, its name, and whether it is closed. */
export interface Owner { kind: Exclude<NoteKind, 'own'>; what: string; name: string; icon: string; closed: boolean; gone: boolean; link: NoteLink }
export function ownerOf(data: Data, link: NoteLink | null): Owner | null {
  if (!link) return null
  const of = (kind: Owner['kind'], what: string, name: string, icon: string, closed: boolean, gone = false): Owner => ({ kind, what, name, icon, closed, gone, link })
  if (link.table === 'tasks') { const t = withId(data.tasks, link.id); return t ? of(t.isProject ? 'projects' : 'tasks', t.persistent ? 'list' : t.isProject ? 'project' : 'task', t.title || 'Untitled', t.icon, !!t.doneDay) : null }
  if (link.table === 'goals') { const g = withId(data.goals, link.id); return g ? of('goals', 'goal', g.name, goalIcon(g), !!g.doneDay) : null }
  if (link.table === 'visions') { const v = withId(data.visions, link.id); return v ? of('visions', 'vision', v.name, v.icon, !!v.doneDay) : null }
  const h = withId(data.habits, link.id), past = h ?? withId(data.pastHabits, link.id)
  return past ? of('habits', 'habit', past.name, past.icon, !h, !h) : null
}
export type NotePlace = 'notes' | 'archive' | 'trash'
/** Where a note is now. What is closed takes its notes to the archive, unless one was put back by hand. */
export const placeOf = (n: Note, owner: Owner | null): NotePlace => (n.trashed !== null ? 'trash' : (n.archived ?? !!owner?.closed) ? 'archive' : 'notes')

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&nbsp;': ' ' }
/** The words of a formatted text, without the signs that format it. */
export const plainText = (md: string) => md
  .replace(/^(\s*)[-*+] \[ \] /gm, '$1☐ ').replace(/^(\s*)[-*+] \[x\] /gim, '$1☑ ').replace(/^(\s*)[-*+] /gm, '$1• ').replace(/^#{1,6} /gm, '').replace(/^> ?/gm, '')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/g, '$2').replace(/(?<![\\\w])([*_`])(?=\S)(.+?)(?<=[^\s\\])\1(?!\w)/g, '$2')
  .replace(/\\([\\`*_{}[\]()#+.!~>|-])/g, '$1').replace(/&(lt|gt|amp|nbsp);/g, m => ENTITIES[m])
/** The first line, and the start of the rest. */
export function noteLines(text: string): { title: string; more: string } {
  const all = text.split('\n'), first = all.findIndex(l => l.trim())
  return { title: first < 0 ? 'New note' : all[first].trim(), more: first < 0 ? '' : plainText(text.slice(all.slice(0, first + 1).join('\n').length + 1, 2000)).split('\n').map(l => l.trim()).filter(Boolean).join(' ').slice(0, 160) }
}
