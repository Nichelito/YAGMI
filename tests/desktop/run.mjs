// Uses the Linux app like a person would, with real folders. Needs a screen: xvfb-run node tests/desktop/run.mjs [installed program]
// Without a program, it runs the app from this folder: first `npx vite build --mode desktop`.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright-core'

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), program = process.argv[2], OUT = process.env.YAGMI_TEST_OUT ?? fs.mkdtempSync(path.join(os.tmpdir(), 'yagmi-shots-'))
const SAMPLE = path.join(REPO, 'tests', 'browser', 'sample.json'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'yagmi-home-')), docs = path.join(home, 'Documents')
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(docs); fs.mkdirSync(path.join(home, '.config'))
fs.writeFileSync(path.join(home, '.config', 'user-dirs.dirs'), 'XDG_DOCUMENTS_DIR="$HOME/Documents"\n')
const wait = ms => new Promise(r => setTimeout(r, ms)), read = (...p) => fs.readFileSync(path.join(...p), 'utf8'), rows = (dir, t) => JSON.parse(read(dir, 'data', `${t}.json`))
const args = [...(program ? [] : [REPO]), ...(process.getuid() === 0 ? ['--no-sandbox'] : []), `--user-data-dir=${path.join(home, '.config', 'YAGMI')}`]
const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') }
let failed = 0, app, page, errors = []
async function start() {
  app = await _electron.launch({ args, env, ...(program ? { executablePath: program } : { executablePath: path.join(REPO, 'node_modules', 'electron', 'dist', 'electron') }) })
  page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await page.waitForSelector('.shell nav, .vault-start')
  await wait(400)
}
/** Presses the cross of the window. */
async function close() {
  const gone = new Promise(r => app.process().once('exit', r))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {})
  await Promise.race([gone, wait(10000).then(() => { throw new Error('did not close') })])
}
const pick = dir => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: !d, filePaths: d ? [d] : [] }) }, dir)
const say = answer => app.evaluate(({ dialog }, a) => { globalThis.asked = []; dialog.showMessageBoxSync = (_, o) => { globalThis.asked.push(o.message); return a } }, answer)
const go = async p => { await page.evaluate(x => { location.hash = x }, p); await wait(350) }
const task = async title => { await go('tasks'); await page.fill('[aria-label="New task"]', title); await page.keyboard.press('Enter') }
const titles = async () => { await go('tasks'); return (await page.locator('.list-group-box .task-line .task-title').allInnerTexts()).sort() }
const shot = n => page.screenshot({ path: path.join(OUT, `desktop-${n}.png`) })
async function step(name, f, want) {
  try {
    const got = await f()
    if (JSON.stringify(got) === JSON.stringify(want)) return console.log('ok', name)
    console.log('!!', name, '\n   expected', JSON.stringify(want), '\n   got     ', JSON.stringify(got))
  } catch (e) { console.log('!!', name, 'could not be done:', String(e).split('\n').slice(0, 3).join(' ')); if (page && !page.isClosed()) await shot(`fail-${name.replace(/\W+/g, '-').slice(0, 30)}`).catch(() => {}) }
  failed++
}
const LIFE = path.join(docs, 'My life'), WORK = path.join(docs, 'Work'), OLD = path.join(docs, 'Old stuff')

await start()
await step('the first start asks for a vault', async () => { await shot('start'); return [await page.locator('.vault-start h2').allInnerTexts(), await page.locator('.place .path').innerText()] }, [['Create a vault', 'Open a folder as a vault'], `${docs}/YAGMI`])
await step('create a vault and use it', async () => {
  await page.fill('.vault-start input.text', 'My life'); await page.click('text="Create"'); await page.waitForSelector('.welcome'); await page.click('text="Later"'); await task('Buy milk'); await wait(500)
  return [rows(LIFE, 'tasks').map(t => t.title), rows(LIFE, 'areas').length, JSON.parse(read(LIFE, 'settings.json')).welcomed]
}, [['Buy milk'], 6, true])
await step('settings go into the vault', async () => { await go('settings'); await page.click('text="Light"'); await wait(500); await page.locator('text="Your data"').scrollIntoViewIfNeeded(); await shot('settings'); return [JSON.parse(read(LIFE, 'settings.json')).theme, await page.locator('.settings .path').innerText()] }, ['light', LIFE])
await step('closing right after typing keeps every word', async () => { await go('notes'); await page.click('text="New note"'); await page.waitForSelector('.note-title:focus'); await page.keyboard.type('Idea'); await page.keyboard.press('Enter'); await page.keyboard.type('the very last word'); await close(); return rows(LIFE, 'notes').map(n => n.text) }, ['Idea\nthe very last word'])
await start()
await step('it opens the same vault again', async () => [await titles(), await page.evaluate(() => document.documentElement.dataset.theme), await page.locator('.welcome').count()], [['Buy milk'], 'light', 0])
await step('a crash loses nothing that was saved', async () => { await task('Before the crash'); await wait(500); const gone = new Promise(r => app.process().once('exit', r)); app.process().kill('SIGKILL'); await gone; await start(); return titles() }, ['Before the crash', 'Buy milk'])
await step('something unsaved: closing asks', async () => {
  await page.click('text="Add task"'); await page.fill('dialog[open] input >> nth=0', 'Half a thought'); await say(0); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await wait(800)
  const r = [await app.evaluate(() => globalThis.asked), await page.inputValue('dialog[open] input >> nth=0')]; await say(1); await close(); return r
}, [['Close without saving?'], 'Half a thought'])
await start()
await step('the folder disappears and comes back', async () => {
  fs.renameSync(LIFE, `${LIFE} x`); await task('Written meanwhile'); await page.waitForSelector('.notice'); await shot('no-folder'); const r = [(await page.locator('.notice span').innerText()).includes('the folder isn’t there'), fs.existsSync(LIFE)]
  await say(0); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await wait(700); r.push(await app.evaluate(() => globalThis.asked))
  fs.renameSync(`${LIFE} x`, LIFE); await page.waitForSelector('text="Everything is saved in your vault again."', { timeout: 15000 }); return [...r, rows(LIFE, 'tasks').length]
}, [true, false, ['Not everything could be saved'], 3])
await step('a change from another computer comes in', async () => {
  const all = rows(LIFE, 'tasks'); fs.writeFileSync(path.join(LIFE, 'data', 'tasks.json'), JSON.stringify(all.map(t => (t.title === 'Buy milk' ? { ...t, title: 'Buy oat milk', updatedAt: Date.now() } : t))))
  await page.evaluate(() => dispatchEvent(new Event('focus'))); await wait(600); return titles()
}, ['Before the crash', 'Buy oat milk', 'Written meanwhile'])
await step('a second vault, from a backup of the browser', async () => {
  await go('settings'); await page.click('text="Other vaults…"'); await page.waitForSelector('.vaults'); await shot('vaults'); await page.setInputFiles('.vault-start input[type=file]', SAMPLE); await page.fill('.vault-start input.text', 'Work'); await shot('from-backup'); await page.click('text="Create"'); await page.waitForSelector('.shell nav'); await wait(600)
  await go('habits'); return [await page.locator('.habit-row .line-name').count(), await page.locator('.welcome').count(), rows(WORK, 'habits').length, rows(WORK, 'checkins').length > 200, rows(LIFE, 'habits').length]
}, [5, 0, 5, true, 0])
await step('vaults don’t mix', async () => { await task('Only for work'); await wait(400); await go('settings'); await page.click('text="Other vaults…"'); await page.click('.vaults button:has-text("My life")'); await page.waitForSelector('.shell nav'); await wait(400); return [await titles(), rows(WORK, 'tasks').some(t => t.title === 'Only for work'), rows(LIFE, 'tasks').some(t => t.title === 'Only for work')] }, [['Before the crash', 'Buy oat milk', 'Written meanwhile'], true, false])
await step('an ordinary folder becomes a vault', async () => {
  fs.mkdirSync(OLD); fs.writeFileSync(path.join(OLD, 'letter.txt'), 'hello'); await go('settings'); await page.click('text="Other vaults…"'); await page.waitForSelector('.vault-start'); await pick(OLD); await page.click('text="Choose a folder…"'); await page.click('text="Make it a vault"'); await page.waitForSelector('.welcome'); await page.click('text="Later"')
  return [read(OLD, 'letter.txt'), fs.existsSync(path.join(OLD, 'yagmi.json'))]
}, ['hello', true])
await step('a picture is an ordinary file', async () => {
  await go('vision'); await page.click('.statement-banner'); await page.fill('dialog[open] textarea >> nth=0', 'I will test'); await page.setInputFiles('dialog[open] input[type=file]', path.join(REPO, 'public', 'icon-512.png')); await wait(700); await page.click('dialog[open] .primary'); await wait(800)
  const files = fs.readdirSync(path.join(OLD, 'pictures')); await page.reload(); await page.waitForSelector('.shell nav'); await go('vision'); await wait(400); return [files.length, await page.evaluate(() => [...document.querySelectorAll('main *')].some(e => getComputedStyle(e).backgroundImage.includes('data:image')))]
}, [1, true])
await step('go back to a dated copy', async () => {
  await go('settings'); await page.click('text="Other vaults…"'); await page.click('.vaults button:has-text("My life")'); await page.waitForSelector('.shell nav'); await wait(300)
  const day = path.join(LIFE, 'copies', '2026-01-02.json'), today = fs.readdirSync(path.join(LIFE, 'copies')).sort().at(-1), copy = JSON.parse(read(LIFE, 'copies', today)); copy.tasks = rows(LIFE, 'tasks').filter(t => t.title !== 'Written meanwhile'); fs.writeFileSync(day, JSON.stringify(copy))
  await page.locator('.task-line:has-text("Before the crash") .edit').click({ timeout: 100 }).catch(() => {}); await go('tasks'); await page.click('.task-line:has-text("Before the crash") .edit'); await page.click('text="Delete task"'); await wait(500); const r = [await titles()]
  await go('settings'); await page.click('text="Go back to…"'); await wait(200); await shot('copies'); await page.click('.list:popover-open button:has-text("January 2")'); await shot('go-back'); await page.click('dialog[open] >> text="Go back"'); await page.waitForSelector('.shell nav'); await wait(600)
  return [...r, await titles(), fs.readdirSync(path.join(LIFE, 'copies')).filter(f => f.includes('before going back')).length]
}, [['Buy oat milk', 'Written meanwhile'], ['Before the crash', 'Buy oat milk'], 1])
await step('a new version is announced', async () => {
  await app.evaluate(({ net, shell }) => { globalThis.opened = []; shell.openExternal = async u => { globalThis.opened.push(u) }; net.fetch = async () => ({ ok: true, json: async () => ({ tag_name: 'v9.0.0', assets: [{ name: 'yagmi_9.0.0_amd64.deb', browser_download_url: 'https://github.com/Nichelito/YAGMI/releases/download/v9.0.0/yagmi_9.0.0_amd64.deb' }] }) }) })
  await go('settings'); await page.click('text="Look for a new version"'); await page.waitForSelector('.notice'); await shot('update'); const r = [(await page.locator('.notice').innerText()).split('\n')]; await page.click('.notice >> text="Download"'); await wait(200); return [...r, await app.evaluate(() => globalThis.opened)]
}, [['YAGMI 9.0.0 is ready.', 'Download', 'Later'], ['https://github.com/Nichelito/YAGMI/releases/download/v9.0.0/yagmi_9.0.0_amd64.deb']])
await step('starting it twice shows the same window', async () => { const r = spawnSync(program ?? path.join(REPO, 'node_modules', 'electron', 'dist', 'electron'), args, { env, timeout: 15000 }); return [r.status, app.windows().length] }, [0, 1])
await step('nothing of what was entered is left outside of the vault', async () => { await close(); const r = spawnSync('grep', ['-rlaE', 'oat milk|very last word', path.join(home, '.config')], { encoding: 'utf8' }); return r.stdout }, '')
await step('a damaged vault: back to a copy', async () => {
  fs.writeFileSync(path.join(LIFE, 'data', 'tasks.json'), '[{"id":'); await start(); await shot('damaged'); const r = [await page.locator('[role=alert] h2').innerText(), read(LIFE, 'data', 'tasks.json')]; await page.click('[role=alert] button:has-text("January 2")'); await page.waitForSelector('.shell nav'); await wait(400); return [...r, await titles()]
}, ['“My life” could not be opened', '[{"id":', ['Before the crash', 'Buy oat milk']])
await step('a missing vault: says so, and the others are there', async () => { await close(); fs.renameSync(LIFE, `${LIFE} x`); await start(); await shot('missing'); const r = [(await page.locator('[role=alert]').innerText()).includes('The folder isn’t there'), await page.locator('.vaults strong').allInnerTexts()]; fs.renameSync(`${LIFE} x`, LIFE); await page.click('text="Try again"'); await page.waitForSelector('.shell nav'); return r }, [true, ['My life', 'Old stuff', 'Work']])
await close()
await step('errors', async () => errors, [])
console.log(failed ? `${failed} steps failed` : 'All steps passed', '- screenshots in', OUT)
fs.rmSync(home, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
