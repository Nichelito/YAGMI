// A vault: an ordinary folder that holds everything someone entered, in files anyone can read.
//
//   yagmi.json       says that this is a vault, and which version its data has
//   settings.json    theme, menu, saved views
//   data/*.json      one file for each kind of thing, one line for each entry
//   pictures/        the pictures, as ordinary picture files
//   sounds/          one's own ringtones, as ordinary sound files
//   notes/*.md       every note, to read, copy or take elsewhere. Written by the app, never read by it
//   journal/*.md     every journal entry, in the same way
//   copies/          a dated copy of all of the above, except for the pictures and sounds
//
// It knows nothing about the screens or about Electron, so that it can be tested on its own.
const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

const TABLES = ['areas', 'visions', 'images', 'profile', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs', 'notes', 'templates', 'entries', 'holidays', 'clock', 'routines', 'groups', 'timeLogs', 'sounds']
const VERSION = 8
const OWN = ['yagmi.json', 'settings.json', 'data', 'pictures', 'copies', 'notes', 'journal', 'sounds']
const DAYS = 14
/** What came with a later version, so that an older vault isn't taken for a damaged one. */
const SINCE = { templates: 6, entries: 6, holidays: 8, clock: 8, routines: 8, groups: 8, timeLogs: 8, sounds: 8 }

/** An error with a short code, for the screens to explain. */
const trouble = (code, file = '') => Object.assign(new Error(`vault:${code}:${file}`), { vault: code, file })
const missing = e => { if (e.code === 'ENOENT') return null; throw e }

/** Writes a file completely or not at all: after a crash or a power cut, the old or the new one is there, never half of one. */
async function put(file, content) {
  const temporary = `${file}.saving`, h = await fs.open(temporary, 'w')
  try { await h.writeFile(content); await h.sync() } finally { await h.close() }
  await fs.rename(temporary, file)
  const folder = await fs.open(path.dirname(file), 'r')
  try { await folder.sync() } catch { /* not every disk can */ } finally { await folder.close() }
}
const lines = rows => (rows.length ? `[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]\n` : '[]\n')
function rowsIn(text, file) {
  let rows
  try { rows = JSON.parse(text) } catch { throw trouble('damaged', file) }
  if (!Array.isArray(rows) || !rows.every(r => r && typeof r === 'object' && typeof r.id === 'string')) throw trouble('damaged', file)
  return rows
}
/** Brings data from an earlier version to this one. The same is written in src/logic/backup.ts, and a test compares them. */
function upgrade(version, d) {
  if (version < 6) d = { ...d, notes: d.notes.map(n => ({ archived: null, trashed: null, ...n })), templates: d.templates ?? [], entries: d.entries ?? [] }
  if (version < 7) d = { ...d, entries: d.entries.map(e => ({ archived: false, trashed: null, ...e })), templates: d.templates.map(t => (t.id === 'day-score' && t.icon === '⭐' ? { ...t, icon: '📆' } : t)) }
  if (version < 8) d = { ...d, tasks: d.tasks.map(t => ({ pending: null, waited: [], ...t })), ...Object.fromEntries(['holidays', 'clock', 'routines', 'groups', 'timeLogs', 'sounds'].map(k => [k, d[k] ?? []])) }
  return d
}
/** Two versions of the same table become one. The latest edit of each entry wins. */
function merge(ours, theirs) {
  const all = new Map(ours.map(r => [r.id, r])), news = []
  for (const r of theirs) if (!all.has(r.id) || r.updatedAt > all.get(r.id).updatedAt) { all.set(r.id, r); news.push(r) }
  return { all: [...all.values()], news }
}
const two = n => String(n).padStart(2, '0')
const dayOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

/** What is kept in files of its own, next to its table: the folder, and how each kind of file ends. */
const KEPT = {
  images: { folder: 'pictures', kind: 'image', types: { jpeg: 'jpg', png: 'png', gif: 'gif', webp: 'webp' } },
  sounds: { folder: 'sounds', kind: 'audio', types: { ogg: 'ogg', wav: 'wav' } },
}
const typeOf = (k, file) => Object.keys(k.types).find(t => k.types[t] === path.extname(file).slice(1))

class Vault {
  /** `now` tells the time, so that tests can choose it. */
  constructor(dir, now = () => new Date()) {
    this.dir = dir
    this.now = now
    this.seen = {}
    this.copied = ''
    this.line = Promise.resolve()
  }
  at(...parts) { return path.join(this.dir, ...parts) }
  file(table) { return this.at('data', `${table}.json`) }
  /** One thing at a time, in the order it was asked for. */
  next(work) { const done = this.line.then(work); this.line = done.catch(() => {}); return done }

  /** What a folder is: a vault, empty, something else, taken (it has files with our names) or missing. */
  static async kind(dir) {
    let names
    try { names = await fs.readdir(dir) } catch (e) { if (e.code === 'ENOENT') return 'missing'; throw e.code === 'ENOTDIR' ? trouble('not a folder') : e }
    if (names.includes('yagmi.json')) return 'vault'
    if (!names.length) return 'empty'
    return names.some(n => OWN.includes(n)) ? 'taken' : 'other'
  }
  /** Makes a folder a vault. What is already in it stays as it is. */
  static async create(dir, { settings = null, tables = {} }, now) {
    const kind = await Vault.kind(dir)
    if (kind === 'vault' || kind === 'taken') throw trouble(kind)
    const v = new Vault(dir, now)
    for (const folder of ['data', 'pictures', 'sounds', 'copies']) await fs.mkdir(v.at(folder), { recursive: true })
    for (const t of TABLES) await v.fill(t, tables[t] ?? [])
    if (settings) await put(v.at('settings.json'), settings)
    // Last, because only this makes it a vault.
    await put(v.at('yagmi.json'), `${JSON.stringify({ app: 'yagmi-vault', version: VERSION, created: dayOf(v.now()) }, null, 2)}\n`)
    return v
  }
  async fill(table, rows) {
    if (KEPT[table]) {
      for (const r of rows) if (!r.deleted && r.data) await this.keep(r.id, r.data)
      rows = rows.map(({ data: _, ...r }) => r)
    }
    await put(this.file(table), lines(rows))
  }
  async sign(table) { const s = await fs.stat(this.file(table)); return `${s.mtimeMs} ${s.size} ${s.ino}` }

  /** Reads everything. Refuses when something is damaged, so that it can't be replaced by nothing. */
  open() {
    return this.next(async () => {
      if (await Vault.kind(this.dir) !== 'vault') throw trouble('missing')
      let about
      try { about = JSON.parse(await fs.readFile(this.at('yagmi.json'), 'utf8')) } catch { throw trouble('damaged', 'yagmi.json') }
      if (about?.app !== 'yagmi-vault' || !Number.isInteger(about.version)) throw trouble('damaged', 'yagmi.json')
      if (about.version > VERSION) throw trouble('newer')
      if (about.version < 5) throw trouble('damaged', 'yagmi.json')
      if (about.version < VERSION) await this.convert(about)
      const tables = {}
      for (const t of TABLES) tables[t] = await this.read(t)
      let settings = await fs.readFile(this.at('settings.json'), 'utf8').catch(missing)
      try { JSON.parse(settings) } catch { settings = null }
      // A dated copy is a safety net. Without space for it, the vault opens all the same.
      await this.copyOfToday().catch(() => {})
      return { settings, tables }
    })
  }
  /** A vault of an earlier version. How it was is kept as a copy first. */
  async convert(about) {
    const had = (await fs.readdir(this.at('data'))).filter(f => TABLES.includes(path.parse(f).name) && f.endsWith('.json')).map(f => path.parse(f).name), old = {}
    for (const t of had) old[t] = rowsIn(await fs.readFile(this.file(t), 'utf8'), `data/${t}.json`)
    for (const t of TABLES) if (!old[t] && !(SINCE[t] > about.version)) throw trouble('damaged', `data/${t}.json`)
    const [day, time] = this.stamp().split(' ')
    await put(this.at('copies', `${day} before version ${VERSION} ${time}.json`), JSON.stringify({ app: 'yagmi', version: about.version, exportedAt: this.now().toISOString(), ...old }))
    // What was already converted when it was interrupted stays.
    const now = upgrade(about.version, old)
    for (const t of TABLES) await put(this.file(t), lines(now[t]))
    await put(this.at('yagmi.json'), `${JSON.stringify({ ...about, version: VERSION }, null, 2)}\n`)
  }
  async read(table) {
    const sign = await this.sign(table).catch(missing), text = sign && await fs.readFile(this.file(table), 'utf8')
    if (!text) throw trouble('damaged', `data/${table}.json`)
    const rows = rowsIn(text, `data/${table}.json`)
    this.seen[table] = sign
    return KEPT[table] ? this.withFiles(table, rows) : rows
  }
  async withFiles(table, rows) {
    const k = KEPT[table], files = new Map((await fs.readdir(this.at(k.folder)).catch(missing) ?? []).filter(f => typeOf(k, f)).map(f => [path.parse(f).name, f]))
    return Promise.all(rows.map(async r => {
      const file = files.get(r.id)
      if (r.deleted) return { ...r, data: '' }
      // Without its file, a picture can't be shown, and a sound can't be played. The entry stays, in case the file comes back.
      return { ...r, data: file ? `data:${k.kind}/${typeOf(k, file)};base64,${await fs.readFile(this.at(k.folder, file), 'base64')}` : null }
    }))
  }

  /**
   * Saves a table. If something else changed the file since we last looked, such as this vault being open on another
   * computer, both are put together. Returns what came from there.
   */
  write(table, text) {
    return this.next(async () => {
      await this.copyOfToday().catch(() => {})
      let news = []
      if (await this.sign(table).catch(missing) !== this.seen[table]) {
        const theirs = await fs.readFile(this.file(table), 'utf8').catch(missing)
        // The folder itself has to be there: a drive that is not connected must not become an empty vault.
        if (theirs === null) await fs.access(this.at('yagmi.json'))
        else {
          let rows = null
          try { rows = rowsIn(theirs, table) } catch { await put(this.at('copies', `${this.stamp()} unreadable ${table}.json`), theirs) }
          if (rows) { const m = merge(JSON.parse(text), rows); news = m.news; if (news.length) text = lines(m.all) }
        }
      }
      await put(this.file(table), text)
      this.seen[table] = await this.sign(table)
      return KEPT[table] ? this.withFiles(table, news) : news
    })
  }
  /** What something else changed in the meantime, by table. */
  changes() {
    return this.next(async () => {
      const found = {}
      for (const t of TABLES) if (await this.sign(t).catch(() => this.seen[t]) !== this.seen[t]) found[t] = await this.read(t).catch(() => [])
      return found
    })
  }
  /** Writes a picture or a sound to a file of its own. */
  async keep(id, data) {
    const m = /^data:(image|audio)\/(\w+);base64,([A-Za-z0-9+/=]*)$/.exec(data), k = m && Object.values(KEPT).find(x => x.kind === m[1])
    if (!k || !Object.hasOwn(k.types, m[2]) || !/^[\w-]+$/.test(id)) throw trouble('not a picture')
    await fs.mkdir(this.at(k.folder), { recursive: true })
    await put(this.at(k.folder, `${id}.${k.types[m[2]]}`), Buffer.from(m[3], 'base64'))
  }
  savePicture(id, data) { return this.next(() => this.keep(id, data)) }
  saveSettings(text) { return this.next(async () => { await fs.access(this.at('yagmi.json')); await put(this.at('settings.json'), text) }) }

  /**
   * Writes the notes or the journal as files to read. `files` holds all of them, by name. Only what changed is written,
   * and a file is only replaced or removed if it is still the way the app wrote it: what someone did to it is theirs.
   */
  writeTexts(folder, files) {
    return this.next(async () => {
      if (folder !== 'notes' && folder !== 'journal') throw trouble('not a folder')
      await fs.access(this.at('yagmi.json'))
      const listed = this.at('data', 'files.json'), wrote = this.texts ??= await fs.readFile(listed, 'utf8').then(JSON.parse).catch(() => ({})), before = { ...wrote[folder] }, now = {}
      const mark = text => crypto.createHash('sha1').update(text).digest('hex'), own = f => this.at(folder, ...f.split('/'))
      if (Object.entries(files).every(([f, text]) => before[f] === mark(text)) && Object.keys(before).every(f => f in files)) return
      await fs.mkdir(this.at(folder, 'Archive'), { recursive: true })
      for (const f of Object.keys(before)) if (!(f in files) && await fs.readFile(own(f), 'utf8').then(mark).catch(missing) === before[f]) await fs.rm(own(f))
      for (const [f, text] of Object.entries(files)) {
        if (!/^(Archive\/)?[^/\\]+\.md$/.test(f) || path.parse(f).name.startsWith('.')) throw trouble('not a note')
        now[f] = mark(text)
        if (before[f] === now[f]) continue
        const there = await fs.readFile(own(f), 'utf8').catch(missing)
        if (there === text) continue
        if (there !== null && mark(there) !== before[f]) await fs.rename(own(f), own(f.replace(/\.md$/, ` (changed elsewhere ${this.stamp()}).md`)))
        await put(own(f), text)
      }
      wrote[folder] = now
      await put(listed, JSON.stringify(wrote))
    })
  }

  // ---- Dated copies ----

  stamp() { const d = this.now(); return `${dayOf(d)} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}` }
  /** Everything as it is on the drive now, in one file like a backup. */
  async everything() {
    const parts = []
    for (const t of TABLES) { const text = await fs.readFile(this.file(t), 'utf8'); rowsIn(text, t); parts.push(`"${t}":${text.trim()}`) }
    return `{"app":"yagmi","version":${VERSION},"exportedAt":"${this.now().toISOString()}",\n${parts.join(',\n')}}\n`
  }
  /** Before the first change of a day, the state it starts from is put aside. */
  async copyOfToday() {
    const day = dayOf(this.now())
    if (this.copied === day) return
    await fs.mkdir(this.at('copies'), { recursive: true })
    const file = this.at('copies', `${day}.json`)
    if (!await fs.stat(file).catch(missing)) await put(file, await this.everything())
    this.copied = day
    await this.tidy()
  }
  /** Keeps the last two weeks, and the first copy of every month. */
  async tidy() {
    const days = (await fs.readdir(this.at('copies'))).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort(), recent = new Set(days.slice(-DAYS))
    for (const [i, f] of days.entries()) if (!recent.has(f) && days[i - 1]?.slice(0, 7) === f.slice(0, 7)) await fs.rm(this.at('copies', f))
  }
  /** The copies to go back to, the latest first. */
  async copies() { return ((await fs.readdir(this.at('copies')).catch(missing)) ?? []).filter(f => /^\d{4}-\d{2}-\d{2}( before (going back|version \d+) [\d.]+)?\.json$/.test(f)).sort().reverse().map(f => f.slice(0, -5)) }
  /** Goes back to a copy, exactly. How things were until now is kept as a copy too. */
  goBack(name) {
    return this.next(async () => {
      if (!(await this.copies()).includes(name)) throw trouble('no copy')
      let copy
      try { copy = JSON.parse(await fs.readFile(this.at('copies', `${name}.json`), 'utf8')); if (!(copy.version >= 5 && copy.version <= VERSION)) throw 0; copy = upgrade(copy.version, copy); for (const t of TABLES) rowsIn(JSON.stringify(copy[t]), t) } catch { throw trouble('damaged', `copies/${name}.json`) }
      const [day, time] = this.stamp().split(' ')
      try { await put(this.at('copies', `${day} before going back ${time}.json`), await this.everything()) }
      // Damaged files can't be put together, but they aren't thrown away either.
      catch (e) { if (e.code === 'ENOSPC') throw e; await fs.cp(this.at('data'), this.at('copies', `${day} ${time} damaged`), { recursive: true }) }
      for (const t of TABLES) await put(this.file(t), lines(copy[t]))
      await put(this.at('yagmi.json'), `${JSON.stringify({ app: 'yagmi-vault', version: VERSION, created: day }, null, 2)}\n`)
    })
  }
}
module.exports = { Vault, TABLES, VERSION, upgrade }
