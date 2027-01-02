// The only things the screens can ask of the computer.
const { contextBridge, ipcRenderer } = require('electron')
const ask = (what, ...args) => ipcRenderer.invoke(what, ...args)
const on = what => tell => { ipcRenderer.on(what, (_, x) => tell(x)) }

contextBridge.exposeInMainWorld('yagmi', {
  // Which vault is open, and its settings, have to be known before the first paint.
  ...ipcRenderer.sendSync('start'),
  load: () => ask('load'),
  write: (vault, table, text) => ask('write', vault, table, text),
  savePicture: (vault, id, data) => ask('picture', vault, id, data),
  saveSettings: (vault, text) => ask('settings', vault, text),
  writeTexts: (vault, folder, files) => ask('texts', vault, folder, files),
  changes: () => ask('changes'),
  listCopies: () => ask('copies'),
  goBack: name => ask('go back', name),
  pickFolder: () => ask('pick folder'),
  kind: dir => ask('kind', dir),
  create: (dir, content) => ask('create', dir, content),
  open: dir => ask('open', dir),
  leave: () => ask('leave'),
  forget: dir => ask('forget', dir),
  showFolder: () => ask('show folder'),
  lookForUpdate: () => ask('look for update'),
  download: () => ask('download'),
  install: () => ask('install'),
  clock: runs => ask('clock', runs),
  tell: text => ask('tell', text),
  onProgress: on('progress'),
  onUpdate: on('update'),
  /** Before closing, everything still has to be saved. Answers whether that worked. */
  onClose: save => { ipcRenderer.on('closing', async () => { let ok = false; try { ok = await save() } finally { ipcRenderer.send('closed', ok) } }) },
})
