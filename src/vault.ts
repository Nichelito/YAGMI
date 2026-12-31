import Dexie from 'dexie'
import { db } from './db'
import { desk } from './desktop'
import { newer, TABLES, type Image, type Synced, type TableName } from './logic'
import { getPrefs, watchPrefs } from './prefs'

// In the Linux app, the vault is what counts. The database in the browser part only holds what is being worked with:
// it is filled from the vault at the start, and every change goes to the vault right away.
const WAIT = 150, AGAIN = 5000
const dirty = new Set<TableName | 'settings'>(), stored = new Set<string>()
let working: Promise<void> | null = null, timer: ReturnType<typeof setTimeout> | undefined, tell: (problem: string | null) => void = () => {}, failing = false

export async function loadVault() {
  const tables = await desk!.load()
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) { await db.table(t).clear(); await db.table(t).bulkPut(tables[t]) }
  })
  for (const i of tables.images as Image[]) if (i.data) stored.add(i.id)
}
async function writeTable(t: TableName) {
  const vault = desk!.vault!.dir
  let rows: Synced[] = await db.table(t).toArray()
  if (t === 'images') {
    for (const i of rows as Image[]) if (!i.deleted && i.data && !stored.has(i.id)) { await desk!.savePicture(vault, i.id, i.data); stored.add(i.id) }
    rows = (rows as Image[]).map(({ data: _, ...r }) => r)
  }
  await take(t, await desk!.write(vault, t, rows.length ? `[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]\n` : '[]\n'))
}
/** Takes over what another computer changed in the same vault. */
async function take(t: TableName, theirs: Synced[]) {
  const news = theirs.length ? newer<Synced>(await db.table(t).toArray(), theirs) : []
  if (t === 'images') for (const i of news as Image[]) if (i.data) stored.add(i.id)
  if (news.length) await db.table(t).bulkPut(news)
}
async function work() {
  // Pictures first, so that nothing ever points to one that isn't there yet.
  for (let t; (t = dirty.has('images') ? 'images' as const : [...dirty][0]); ) {
    dirty.delete(t)
    try { await (t === 'settings' ? desk!.saveSettings(desk!.vault!.dir, JSON.stringify(getPrefs(), null, 1)) : writeTable(t)) } catch (e) { dirty.add(t); throw e }
  }
}
/** Saves what isn't saved yet. Says whether everything is. */
async function save(): Promise<boolean> {
  clearTimeout(timer)
  timer = undefined
  try {
    while (working || dirty.size) await (working ??= work().finally(() => { working = null }))
    if (failing) tell(null)
    failing = false
    return true
  } catch (e) {
    if (!failing) tell(reason(e))
    failing = true
    timer = setTimeout(() => void save(), AGAIN)
    return false
  }
}
const mark = (t: TableName | 'settings') => { dirty.add(t); if (!failing) timer ??= setTimeout(() => void save(), WAIT) }

export function reason(e: unknown): string {
  const text = String((e as Error)?.message ?? e), why = /ENOSPC|EDQUOT/.test(text) ? 'the disk is full' : /EACCES|EPERM|EROFS/.test(text) ? 'YAGMI is not allowed to write there' : /ENOENT|vault:missing/.test(text) ? 'the folder isn’t there. Was it moved, or is a drive not connected?' : 'something went wrong'
  return `Your last changes are not in your vault yet: ${why}${why.endsWith('?') ? '' : '.'} YAGMI keeps trying, so leave it open.`
}
/** Everything typed so far is saved: also what a note was still waiting to save. */
export async function saveAll(): Promise<boolean> {
  dispatchEvent(new Event('pagehide'))
  await new Promise(r => setTimeout(r, 30))
  await db.transaction('r', db.notes, () => db.notes.count())
  dirty.add('notes')
  return save()
}
/** From now on, every change goes to the vault. `say` gets a problem, or null once it is solved. */
export function keepSaved(say: (problem: string | null) => void) {
  tell = say
  Dexie.on('storagemutated', parts => {
    for (const part of Object.keys(parts)) { const t = part.split('/')[3] as TableName; if (part.startsWith(`idb://${db.name}/`) && TABLES.includes(t)) mark(t) }
  })
  watchPrefs(() => mark('settings'))
  desk!.onClose(saveAll)
  // Back from another program: perhaps something came in from another computer.
  addEventListener('focus', () => void desk!.changes().then(async all => { for (const [t, rows] of Object.entries(all)) await take(t as TableName, rows) }).catch(() => { /* saving will tell */ }))
}
/** Goes to another vault, or to the screen to choose one. */
export async function goTo(dir: string | null) {
  if (!await saveAll()) return
  await (dir ? desk!.open(dir) : desk!.leave())
  location.hash = ''
  location.reload()
}
export async function goBackTo(copy: string) {
  if (!await saveAll()) return
  await desk!.goBack(copy)
  location.reload()
}
