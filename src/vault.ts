import Dexie from 'dexie'
import { db } from './db'
import { desk } from './desktop'
import { journalFiles, newer, noteFiles, ownerOf, placeOf, readable, TABLES, templatesFrom, type Data, type Entry, type Image, type Note, type Synced, type TableName, type Template } from './logic'
import { getPrefs, watchPrefs } from './prefs'

// In the Linux app, the vault is what counts. The database in the browser part only holds what is being worked with:
// it is filled from the vault at the start, and every change goes to the vault right away.
const WAIT = 150, AGAIN = 5000, CALM = 3000
const dirty = new Set<TableName | 'settings'>(), stored = new Set<string>()
let working: Promise<void> | null = null, timer: ReturnType<typeof setTimeout> | undefined, tell: (problem: string | null) => void = () => {}, failing = false

/** These have a file of their own for each entry. */
const KEPT = ['images', 'sounds'] as const, kept = (t: TableName) => (KEPT as readonly TableName[]).includes(t)
export async function loadVault() {
  const tables = await desk!.load()
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) { await db.table(t).clear(); await db.table(t).bulkPut(tables[t]) }
  })
  for (const t of KEPT) for (const i of tables[t] as Image[]) if (i.data) stored.add(i.id)
}
async function writeTable(t: TableName) {
  const vault = desk!.vault!.dir
  let rows: Synced[] = await db.table(t).toArray()
  if (kept(t)) {
    for (const i of rows as Image[]) if (!i.deleted && i.data && !stored.has(i.id)) { await desk!.savePicture(vault, i.id, i.data); stored.add(i.id) }
    rows = (rows as Image[]).map(({ data: _, ...r }) => r)
  }
  await take(t, await desk!.write(vault, t, rows.length ? `[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]\n` : '[]\n'))
}
/** Takes over what another computer changed in the same vault. */
async function take(t: TableName, theirs: Synced[]) {
  const news = theirs.length ? newer<Synced>(await db.table(t).toArray(), theirs) : []
  if (kept(t)) for (const i of news as Image[]) if (i.data) stored.add(i.id)
  if (news.length) await db.table(t).bulkPut(news)
}
async function work() {
  // Pictures and sounds first, so that nothing ever points to one that isn't there yet.
  for (let t; (t = KEPT.find(k => dirty.has(k)) ?? [...dirty][0]); ) {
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

// Notes and journal are also written as plain text files, to read and keep without the app. They are never read back.
const texts = new Set<'notes' | 'journal'>(['notes', 'journal'])
let quiet: ReturnType<typeof setTimeout> | undefined
async function noteTexts() {
  const all = (await db.notes.toArray()).filter((n): n is Note => readable('notes', n) && !n.deleted && n.trashed === null && !!n.text.trim())
  const on = async <T extends Synced>(t: 'tasks' | 'goals' | 'visions' | 'habits') => (await db.table<T, string>(t).bulkGet(all.flatMap(n => (n.link?.table === t ? [n.link.id] : [])))).filter((x): x is Awaited<T> => !!x && readable(t, x))
  const [tasks, goals, visions, habits] = [await on<Data['tasks'][number]>('tasks'), await on<Data['goals'][number]>('goals'), await on<Data['visions'][number]>('visions'), await on<Data['habits'][number]>('habits')]
  const there = { tasks: tasks.filter(x => !x.deleted), goals: goals.filter(x => !x.deleted), visions: visions.filter(x => !x.deleted), habits: habits.filter(x => !x.deleted), pastHabits: habits.filter(x => x.deleted) } as Partial<Data> as Data
  return noteFiles(all.map(note => { const o = ownerOf(there, note.link); return { note, archived: placeOf(note, o) === 'archive', on: o ? `On the ${o.what} “${o.name}”` : '' } }))
}
async function journalTexts() {
  const looks = new Map(templatesFrom((await db.templates.toArray()).filter((t): t is Template => readable('templates', t))).map(t => [t.id, t.icon]))
  return journalFiles((await db.entries.toArray()).filter((e): e is Entry => readable('entries', e) && !e.deleted).map(e => ({ ...e, icon: looks.get(e.templateId) ?? e.icon })))
}
/** Writes the text files that are out of date. If that fails it is tried again with the next change: the data itself is safe in the vault. */
async function writeTexts() {
  clearTimeout(quiet)
  for (const folder of [...texts]) {
    texts.delete(folder)
    try { await desk!.writeTexts(desk!.vault!.dir, folder, await (folder === 'notes' ? noteTexts() : journalTexts())) } catch { texts.add(folder) }
  }
}
const later = (t: TableName | 'settings') => {
  if (t === 'entries' || t === 'templates') texts.add('journal')
  else if (t === 'notes' || t === 'tasks' || t === 'goals' || t === 'visions' || t === 'habits') texts.add('notes')
  else return
  clearTimeout(quiet)
  quiet = setTimeout(() => void writeTexts(), CALM)
}
const mark = (t: TableName | 'settings') => { later(t);  dirty.add(t); if (!failing) timer ??= setTimeout(() => void save(), WAIT) }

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
  dirty.add('entries')
  const ok = await save()
  if (ok) await writeTexts()
  return ok
}
/** From now on, every change goes to the vault. `say` gets a problem, or null once it is solved. */
export function keepSaved(say: (problem: string | null) => void) {
  tell = say
  Dexie.on('storagemutated', parts => {
    for (const part of Object.keys(parts)) { const t = part.split('/')[3] as TableName; if (part.startsWith(`idb://${db.name}/`) && TABLES.includes(t)) mark(t) }
  })
  watchPrefs(() => mark('settings'))
  desk!.onClose(saveAll)
  quiet = setTimeout(() => void writeTexts(), CALM)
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
