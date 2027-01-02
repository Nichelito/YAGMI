// YAGMI as an app of its own on Linux. The screens are the same as in the browser. What they save goes to a vault.
const { app, BrowserWindow, dialog, ipcMain, Menu, net, Notification, protocol, session, shell } = require('electron')
const { spawn } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { Vault } = require('./vault.cjs')

const PAGES = path.join(__dirname, '..', 'dist-desktop'), HOME = 'app://yagmi/'
const REPO = 'https://github.com/Nichelito/YAGMI', LATEST = 'https://api.github.com/repos/Nichelito/YAGMI/releases/latest'

app.setName('YAGMI')
// Kept from the start: once an update has replaced it, the system calls the running program a deleted one.
const SELF = process.execPath
// Another copy of the app would save to the same vault. Starting it again shows the one that is open.
if (!app.requestSingleInstanceLock()) app.exit(0)
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

// ---- What the app remembers by itself: which vaults there are, and where the window was ----

const memory = path.join(app.getPath('userData'), 'yagmi.json')
let known = { last: null, recent: [], bounds: null }
try { known = { ...known, ...JSON.parse(fs.readFileSync(memory, 'utf8')) } } catch { /* the first start */ }
function remember(change) {
  known = { ...known, ...change }
  try { fs.mkdirSync(path.dirname(memory), { recursive: true }); fs.writeFileSync(`${memory}.saving`, JSON.stringify(known, null, 2)); fs.renameSync(`${memory}.saving`, memory) } catch { /* it asks again next time */ }
}
// Opened for the first time since an update: that is said once.
let updated = !!known.last && known.version !== app.getVersion()
if (known.version !== app.getVersion()) remember({ version: app.getVersion() })
const use = dir => remember({ last: dir, recent: [dir, ...known.recent.filter(d => d !== dir)].slice(0, 8) })

// ---- The vault ----

let window = null, vault = null, content = null, update = null, restart = false, ticking = false
const nameOf = dir => ({ dir, name: path.basename(dir) || dir })
/** Asked by every page as it starts. */
async function start() {
  const base = { version: app.getVersion(), updated, documents: app.getPath('documents'), recent: known.recent.map(nameOf), update, vault: null, settings: null, problem: null, copies: [] }
  vault = content = null
  updated = false
  if (!known.last) return base
  const v = new Vault(known.last)
  try {
    const { settings, tables } = await v.open()
    vault = v
    content = tables
    return { ...base, vault: nameOf(v.dir), settings }
  } catch (e) {
    // A damaged vault stays at hand, to go back to one of its copies.
    if (e.vault === 'damaged') vault = v
    return { ...base, problem: { ...nameOf(v.dir), code: e.vault ?? e.code ?? 'unknown', file: e.file ?? '' }, copies: e.vault === 'damaged' ? await v.copies().catch(() => []) : [] }
  }
}
ipcMain.on('start', e => { start().then(x => { e.returnValue = x }) })
const current = dir => { if (!vault || (dir && vault.dir !== dir)) throw new Error('vault:closed:'); return vault }
const answer = {
  'load': () => { const c = content; content = null; return c },
  'write': (dir, table, text) => current(dir).write(table, text),
  'picture': (dir, id, data) => current(dir).savePicture(id, data),
  'settings': (dir, text) => current(dir).saveSettings(text),
  'texts': (dir, folder, files) => current(dir).writeTexts(folder, files),
  'changes': () => current().changes(),
  'copies': () => current().copies(),
  'go back': name => current().goBack(name),
  'pick folder': async () => (await dialog.showOpenDialog(window, { title: 'Choose a folder', defaultPath: app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] })).filePaths[0] ?? null,
  'kind': dir => Vault.kind(dir),
  'create': async (dir, what) => { await Vault.create(dir, what); use(dir) },
  'open': dir => use(dir),
  'leave': () => remember({ last: null }),
  'forget': dir => { remember({ recent: known.recent.filter(d => d !== dir) }); return known.recent.map(nameOf) },
  'show folder': () => shell.openPath(current().dir),
  'look for update': lookForUpdate,
  'install': install,
  // A clock that runs goes on without the window, but it can't ring.
  'clock': runs => { ticking = !!runs },
  'tell': text => { if (!window?.isFocused() && Notification.isSupported()) { const n = new Notification({ title: 'YAGMI', body: String(text).slice(0, 200), silent: true }); n.on('click', () => { window?.show(); window?.focus() }); n.show() } },
  'download': () => { if (update) return shell.openExternal(update.url) },
}
const TABLE = new Set(require('./vault.cjs').TABLES)
for (const [what, f] of Object.entries(answer)) ipcMain.handle(what, (e, ...args) => {
  if (e.senderFrame !== window?.webContents.mainFrame || !e.senderFrame.url.startsWith(HOME)) throw new Error('Not allowed')
  if (what === 'write' && !TABLE.has(args[1])) throw new Error('Not allowed')
  return f(...args)
})

// ---- New versions ----

const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] || 0) > (y[i] || 0); return false }
/** Asks GitHub which version is the latest. That is the only thing the app does online by itself. */
async function lookForUpdate() {
  const r = await net.fetch(LATEST, { headers: { accept: 'application/vnd.github+json' } })
  if (!r.ok) throw new Error('No answer')
  const release = await r.json(), version = String(release.tag_name).replace(/^v/, ''), file = release.assets?.find(a => a.name.endsWith('.deb'))
  if (/^\d+\.\d+\.\d+$/.test(version) && newer(version, app.getVersion()) && file?.browser_download_url.startsWith(`${REPO}/`)) {
    update = { version, url: file.browser_download_url }
    digest = /^sha256:[0-9a-f]{64}$/.test(file.digest) ? file.digest.slice(7) : null
    window?.webContents.send('update', update)
  }
  return update
}

let digest = null, installing = null
const tell = (step, share = 0) => window?.webContents.send('progress', { step, share })
/** Runs a program and gives its exit code, or null if it isn't there. */
const run = (program, args) => new Promise(done => { spawn(program, args, { stdio: 'ignore' }).on('error', () => done(null)).on('close', done) })
async function install() {
  installing ??= (async () => {
    // Without a way to check the file, or on a system without these tools, the browser downloads it instead.
    if (!update || !digest) return 'by hand'
    const folder = await fs.promises.mkdtemp(path.join(app.getPath('temp'), 'yagmi-update-')), file = path.join(folder, `yagmi_${update.version}.deb`)
    try {
      tell('download')
      const r = await net.fetch(update.url)
      if (!r.ok || !r.body) throw new Error('No answer')
      const size = Number(r.headers.get('content-length')), hash = crypto.createHash('sha256'), out = fs.createWriteStream(file)
      let got = 0, told = 0
      for await (const part of r.body) {
        hash.update(part)
        got += part.length
        if (!out.write(part)) await new Promise(go => out.once('drain', go))
        if (size && got / size - told > 0.01) tell('download', (told = got / size))
      }
      await new Promise((done, bad) => { out.on('error', bad); out.end(done) })
      tell('check')
      // Exactly the file that was published, or nothing at all.
      if (hash.digest('hex') !== digest) throw new Error('Not the right file')
      tell('install')
      const code = await run('pkexec', ['/usr/bin/apt-get', 'install', '-y', '-o', 'DPkg::Lock::Timeout=60', file])
      if (code === 126) return 'cancelled'
      if (code !== 0) return 'by hand'
      tell('restart')
      restart = true
      window?.close()
      return 'restarting'
    } catch { return 'by hand' } finally { await fs.promises.rm(folder, { recursive: true, force: true }).catch(() => {}) }
  })().finally(() => { installing = null })
  return installing
}

// ---- The window ----

const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' }
const RULES = "default-src 'none'; script-src 'self'; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https:; worker-src 'self' blob:; base-uri 'none'; form-action 'self'"
async function page(request) {
  const file = path.join(PAGES, path.normalize(decodeURIComponent(new URL(request.url).pathname)).replace(/\/$/, '/index.html'))
  if (!file.startsWith(PAGES + path.sep)) return new Response('', { status: 403 })
  try { return new Response(await fs.promises.readFile(file), { headers: { 'content-type': MIME[path.extname(file).slice(1)] ?? 'application/octet-stream', 'content-security-policy': RULES } }) } catch { return new Response('', { status: 404 }) }
}
function open() {
  // Nothing of what is entered stays outside of the vault: the browser part of the app keeps its copy in memory only.
  const memoryOnly = session.fromPartition('vault', { cache: false })
  if (!memoryOnly.protocol.isProtocolHandled('app')) memoryOnly.protocol.handle('app', page)
  memoryOnly.setPermissionRequestHandler((_, __, done) => done(false))
  window = new BrowserWindow({
    width: 1280, height: 860, ...known.bounds, minWidth: 360, minHeight: 480, title: 'YAGMI', icon: path.join(PAGES, 'icon-512.png'), backgroundColor: '#15173a', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), session: memoryOnly, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  })
  if (known.maximized) window.maximize()
  const { webContents: web } = window
  web.setWindowOpenHandler(({ url }) => { if (/^(https?:\/\/|mailto:)/.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  web.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); if (url.startsWith('https://')) void shell.openExternal(url) } })
  web.on('context-menu', (_, at) => {
    const items = [at.isEditable && { role: 'cut', enabled: at.editFlags.canCut }, (at.isEditable || at.selectionText) && { role: 'copy', enabled: at.editFlags.canCopy }, at.isEditable && { role: 'paste' }, at.isEditable && { role: 'selectAll' }].filter(Boolean)
    if (items.length) Menu.buildFromTemplate(items).popup({ window })
  })
  const sure = (message, detail, stay, go) => dialog.showMessageBoxSync(window, { type: 'question', message, detail, buttons: [stay, go], defaultId: 0, cancelId: 0 }) === 1
  // Something typed in a window that is still open.
  web.on('will-prevent-unload', e => { saved = false; if (sure('Close without saving?', 'What you are typing in the open window is not saved yet.', 'Stay', 'Discard it')) { saved = true; e.preventDefault() } })
  let saved = false, asked = false
  const finish = ok => {
    if (!asked) return
    asked = false
    clearTimeout(patience)
    if (!ok && !sure('Not everything could be saved', 'YAGMI could not write the last changes to your vault. If you close it now, they are lost.', 'Stay', 'Close anyway')) { restart = false; return }
    saved = true
    window.close()
  }
  let patience
  ipcMain.removeAllListeners('closed')
  ipcMain.on('closed', (_, ok) => finish(ok))
  window.on('close', e => {
    if (saved || web.isCrashed()) return remember({ bounds: window.getNormalBounds(), maximized: window.isMaximized() })
    e.preventDefault()
    if (asked) return
    if (ticking && !restart && !sure('A clock is running', 'Its time goes on while YAGMI is closed, but it can’t ring.', 'Stay', 'Close')) return
    asked = true
    patience = setTimeout(() => finish(false), 8000)
    web.send('closing')
  })
  window.on('closed', () => { window = null; if (restart) app.relaunch({ execPath: SELF, args: process.argv.slice(1) }) })
  web.on('render-process-gone', (_, { reason }) => { if (reason !== 'clean-exit') web.reload() })
  web.on('did-start-loading', () => { ticking = false })
  void window.loadURL(HOME)
}
const view = (label, accelerator, click) => ({ label, accelerator, click })
Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'YAGMI', submenu: [view('Back', 'Alt+Left', () => window?.webContents.navigationHistory.goBack()), { role: 'reload' }, { type: 'separator' }, { role: 'quit' }] },
  { role: 'editMenu' },
  { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomIn', accelerator: 'CommandOrControl+=', visible: false }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
]))
app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus() } })
app.on('window-all-closed', () => app.quit())
void app.whenReady().then(() => {
  open()
  if (!app.isPackaged) return
  const look = () => void lookForUpdate().catch(() => { /* offline */ })
  setTimeout(look, 5000)
  setInterval(look, 6 * 3_600_000)
})
