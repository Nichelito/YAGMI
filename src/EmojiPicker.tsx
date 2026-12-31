import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { PopButton } from './ui'

type Row = [emoji: string, group: number, name: string, words: string]
interface Entry { emoji: string; group: number; name: string; order: number; exact: Set<string>; words: string[] }
const GROUPS: Record<number, string> = { 0: 'Smileys', 1: 'People', 3: 'Animals and nature', 4: 'Food and drink', 5: 'Travel and places', 6: 'Activities', 7: 'Objects', 8: 'Symbols', 9: 'Flags' }
const files = import.meta.glob<{ default: Row[] }>('./emoji/*.json')
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

let loading: Promise<Entry[]> | undefined
/** All emojis, findable in English and in the languages set in the browser. */
function load(): Promise<Entry[]> {
  loading ??= (async () => {
    const langs = [...new Set(['en', ...navigator.languages.map(l => l.slice(0, 2))])].filter(l => `./emoji/${l}.json` in files)
    const lists = await Promise.all(langs.map(async l => (await files[`./emoji/${l}.json`]()).default))
    return lists[0].map(([emoji, group, name], i) => {
      const terms = lists.flatMap(l => [l[i][2], ...l[i][3].split('|')]).map(fold)
      return { emoji, group, name, order: i, exact: new Set(terms), words: [...new Set(terms.flatMap(t => t.split(/[^\p{L}\p{N}]+/u)))].filter(Boolean) }
    })
  })()
  loading.catch(() => { loading = undefined })
  return loading
}
/** Every word typed must begin a word of the emoji. Whole-word matches come first. */
function search(all: Entry[], text: string): Entry[] {
  const typed = fold(text).trim(), parts = typed.split(/\s+/)
  return all.flatMap(e => {
    if (e.emoji === text.trim()) return [{ e, rank: -1 }]
    if (!parts.every(p => e.words.some(w => w.startsWith(p)))) return []
    return [{ e, rank: fold(e.name) === typed ? 0 : parts.every(p => fold(e.name).split(/[^\p{L}\p{N}]+/u).includes(p)) ? 1 : e.exact.has(typed) ? 2 : fold(e.name).startsWith(typed) ? 3 : parts.every(p => e.words.includes(p)) ? 4 : 5 }]
  }).sort((a, b) => a.rank - b.rank || a.e.order - b.e.order).map(x => x.e)
}

function Panel({ value, optional, onPick }: { value: string; optional: boolean; onPick: (e: string) => void }) {
  const [all, setAll] = useState<Entry[] | null>(null)
  const [text, setText] = useState('')
  const query = useDeferredValue(text)
  useEffect(() => { let on = true; void load().then(a => on && setAll(a), () => on && setAll([])); return () => { on = false } }, [])
  const found = useMemo(() => (all && query.trim() ? search(all, query) : null), [all, query])
  const grid = (list: Entry[]) => <div className="emoji-grid">{list.map(e => <button type="button" key={e.emoji} title={e.name} aria-label={e.name} aria-pressed={e.emoji === value} onClick={() => onPick(e.emoji)}>{e.emoji}</button>)}</div>
  return (
    <>
      <div className="emoji-search">
        <input className="text" data-autofocus aria-label="Search emojis" placeholder="Search" value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (all && text.trim()) { const first = search(all, text)[0]; if (first) onPick(first.emoji) } } }} />
        {optional && value && <button type="button" className="quiet" onClick={() => onPick('')}>No icon</button>}
      </div>
      <div className="emoji-scroll">
        {found ? (found.length ? grid(found) : <p className="hint">Nothing found. Try another word.</p>)
          : all && Object.entries(GROUPS).map(([g, name]) => <section key={g} className="emoji-group"><h4>{name}</h4>{grid(all.filter(e => e.group === Number(g)))}</section>)}
      </div>
    </>
  )
}

export function EmojiPicker({ value, onPick, label, optional = false }: { value: string; onPick: (icon: string) => void; label: string; optional?: boolean }) {
  return (
    <PopButton label={label} className="icon-button" panel="emoji-pop" button={value || <span className="no-icon">+</span>}>
      {close => <Panel value={value} optional={optional} onPick={e => { onPick(e); close() }} />}
    </PopButton>
  )
}
