// A vault: an ordinary folder that holds everything someone entered, in files anyone can read.
//
//   yagmi.json       says that this is a vault, and which version its data has
//   settings.json    theme, menu, saved views
//   data/*.json      one file for each kind of thing, one line for each entry
//   pictures/        the pictures, as ordinary picture files
//   copies/          a dated copy of all of the above, except for the pictures
//
// It knows nothing about the screens or about Electron, so that it can be tested on its own.
const fs = require('node:fs/promises')
const path = require('node:path')

const TABLES = ['areas', 'visions', 'images', 'profile', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs', 'notes']
const VERSION = 5
const OWN = ['yagmi.json', 'settings.json', 'data', 'pictures', 'copies']
const DAYS = 14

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
/** Two versions of the same table become one. The latest edit of each entry wins. */
function merge(ours, theirs) {
  const all = new Map(ours.map(r => [r.id, r])), news = []
  for (const r of theirs) if (!all.has(r.id) || r.updatedAt > all.get(r.id).updatedAt) { all.set(r.id, r); news.push(r) }
  return { all: [...all.values()], news }
}
const two = n => String(n).padStart(2, '0')
const dayOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

const TYPES = { jpeg: 'jpg', png: 'png', gif: 'gif', webp: 'webp' }
const typeOf = file => Object.keys(TYPES).find(t => TYPES[t] === path.extname(file).slice(1))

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
    for (const folder of ['data', 'pictures', 'copies']) await fs.mkdir(v.at(folder), { recursive: true })
    for (const t of TABLES) await v.fill(t, tables[t] ?? [])
    if (settings) await put(v.at('settings.json'), settings)
    // Last, because only this makes it a vault.
    await put(v.at('yagmi.json'), `${JSON.stringify({ app: 'yagmi-vault', version: VERSION, created: dayOf(v.now()) }, null, 2)}\n`)
    return v
  }
  async fill(table, rows) {
    if (table === 'images') {
      for (const r of rows) if (!r.deleted && r.data) await this.picture(r.id, r.data)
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
      const tables = {}
      for (const t of TABLES) tables[t] = await this.read(t)
      let settings = await fs.readFile(this.at('settings.json'), 'utf8').catch(missing)
      try { JSON.parse(settings) } catch { settings = null }
      // A dated copy is a safety net. Without space for it, the vault opens all the same.
      await this.copyOfToday().catch(() => {})
      return { settings, tables }
    })
  }
  async read(table) {
    const sign = await this.sign(table).catch(missing), text = sign && await fs.readFile(this.file(table), 'utf8')
    if (!text) throw trouble('damaged', `data/${table}.json`)
    const rows = rowsIn(text, `data/${table}.json`)
    this.seen[table] = sign
    return table === 'images' ? this.withPictures(rows) : rows
  }
  async withPictures(rows) {
    const files = new Map((await fs.readdir(this.at('pictures')).catch(missing) ?? []).filter(typeOf).map(f => [path.parse(f).name, f]))
    return Promise.all(rows.map(async r => {
      const file = files.get(r.id)
      if (r.deleted) return { ...r, data: '' }
      // Without its file, a picture can't be shown. The entry stays, in case the file comes back.
      return { ...r, data: file ? `data:image/${typeOf(file)};base64,${await fs.readFile(this.at('pictures', file), 'base64')}` : null }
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
      return table === 'images' ? this.withPictures(news) : news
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
  async picture(id, data) {
    const m = /^data:image\/(jpeg|png|gif|webp);base64,([A-Za-z0-9+/=]*)$/.exec(data)
    if (!m || !/^[\w-]+$/.test(id)) throw trouble('not a picture')
    await put(this.at('pictures', `${id}.${TYPES[m[1]]}`), Buffer.from(m[2], 'base64'))
  }
  savePicture(id, data) { return this.next(() => this.picture(id, data)) }
  saveSettings(text) { return this.next(async () => { await fs.access(this.at('yagmi.json')); await put(this.at('settings.json'), text) }) }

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
  async copies() { return ((await fs.readdir(this.at('copies')).catch(missing)) ?? []).filter(f => /^\d{4}-\d{2}-\d{2}( before going back [\d.]+)?\.json$/.test(f)).sort().reverse().map(f => f.slice(0, -5)) }
  /** Goes back to a copy, exactly. How things were until now is kept as a copy too. */
  goBack(name) {
    return this.next(async () => {
      if (!(await this.copies()).includes(name)) throw trouble('no copy')
      let copy
      try { copy = JSON.parse(await fs.readFile(this.at('copies', `${name}.json`), 'utf8')); if (copy.version !== VERSION) throw 0; for (const t of TABLES) rowsIn(JSON.stringify(copy[t]), t) } catch { throw trouble('damaged', `copies/${name}.json`) }
      const [day, time] = this.stamp().split(' ')
      try { await put(this.at('copies', `${day} before going back ${time}.json`), await this.everything()) }
      // Damaged files can't be put together, but they aren't thrown away either.
      catch (e) { if (e.code === 'ENOSPC') throw e; await fs.cp(this.at('data'), this.at('copies', `${day} ${time} damaged`), { recursive: true }) }
      for (const t of TABLES) await put(this.file(t), lines(copy[t]))
      await put(this.at('yagmi.json'), `${JSON.stringify({ app: 'yagmi-vault', version: VERSION, created: day }, null, 2)}\n`)
    })
  }
}
module.exports = { Vault, TABLES, VERSION }
