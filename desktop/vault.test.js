import { mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, expect, it } from 'vitest'
import { parseBackup, TABLES as APP_TABLES, upgrade as appUpgrade, VERSION as APP_VERSION } from '../src/logic'
import vaults from './vault.cjs'

const { Vault, TABLES, upgrade, VERSION } = vaults
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const row = (id, updatedAt = 1, over = {}) => ({ id, updatedAt, deleted: false, name: id, ...over }), text = rows => JSON.stringify(rows)
let home, dir, time
const now = () => new Date(time)
const make = async (tables = {}) => { await Vault.create(dir, { settings: '{"theme":"light"}', tables }, now); const v = new Vault(dir, now); await v.open(); return v }
const again = async () => { const v = new Vault(dir, now); return { v, ...(await v.open()) } }
beforeEach(async () => { home = await mkdtemp(path.join(tmpdir(), 'vault-')); dir = path.join(home, 'My life'); time = new Date(2026, 11, 31, 10).getTime() })

it('knows the same data as the app', () => { expect([...TABLES].sort()).toEqual([...APP_TABLES].sort()); expect(VERSION).toBe(APP_VERSION) })
it('brings old data up to date the same way as the app', () => { const old = () => ({ notes: [{ id: 'n', text: 'x' }], tasks: [{ id: 't' }] }); expect(upgrade(5, old())).toMatchObject(appUpgrade(5, old()))
  const six = () => ({ ...old(), templates: [{ id: 'day-score', icon: '⭐' }, { id: 'x', icon: '⭐' }], entries: [{ id: 'e', day: '2026-01-01' }] }); expect(upgrade(6, six())).toEqual(appUpgrade(6, six())); expect(upgrade(6, six()).entries[0]).toMatchObject({ archived: false, trashed: null }) })
it('gives back what was put in, in files that can be read', async () => {
  const v = await make({ tasks: [row('a')], images: [{ id: 'pic', updatedAt: 1, deleted: false, data: DOT }] })
  await v.write('tasks', text([row('a'), row('é "b"')]))
  const { settings, tables } = await again()
  expect([settings, tables.tasks.map(t => t.name), tables.images[0].data === DOT, tables.goals]).toEqual(['{"theme":"light"}', ['a', 'é "b"'], true, []])
  expect((await readdir(dir)).sort()).toEqual(['copies', 'data', 'pictures', 'settings.json', 'yagmi.json'])
  expect((await readFile(path.join(dir, 'pictures', 'pic.png'))).subarray(1, 4).toString()).toBe('PNG')
  expect(await readFile(path.join(dir, 'data', 'images.json'), 'utf8')).not.toContain('base64')
})
it('leaves alone what was in a folder, and never makes a vault over another', async () => {
  await mkdir(dir); await writeFile(path.join(dir, 'letter.txt'), 'hello')
  expect(await Vault.kind(dir)).toBe('other')
  await make()
  expect(await readFile(path.join(dir, 'letter.txt'), 'utf8')).toBe('hello')
  await expect(Vault.create(dir, {}, now)).rejects.toMatchObject({ vault: 'vault' })
  const other = path.join(home, 'x'); await mkdir(path.join(other, 'data'), { recursive: true })
  await expect(Vault.create(other, {}, now)).rejects.toMatchObject({ vault: 'taken' })
})
it.each([['cut off', '[\n{"id":"a",'], ['empty', ''], ['something else', '{"a":1}'], ['without ids', '[{}]']])('refuses to open when a file is %s, and changes nothing', async (_, broken) => {
  await make({ tasks: [row('a')] })
  await writeFile(path.join(dir, 'data', 'tasks.json'), broken)
  await expect(again()).rejects.toMatchObject({ vault: 'damaged', file: 'data/tasks.json' })
  expect(await readFile(path.join(dir, 'data', 'tasks.json'), 'utf8')).toBe(broken)
})
it('refuses when a file is gone, or when a newer app used it', async () => {
  await make(); await rm(path.join(dir, 'data', 'goals.json'))
  await expect(again()).rejects.toMatchObject({ vault: 'damaged' })
  await writeFile(path.join(dir, 'yagmi.json'), '{"app":"yagmi-vault","version":99}')
  await expect(again()).rejects.toMatchObject({ vault: 'newer' })
})
it('does not make a new vault when the drive is gone, and goes on when it is back', async () => {
  const v = await make({ tasks: [row('a')] })
  await rename(dir, `${dir} away`)
  await expect(v.write('tasks', text([row('a'), row('b')]))).rejects.toThrow('ENOENT')
  await expect(v.saveSettings('{}')).rejects.toThrow('ENOENT')
  expect(await readdir(home)).toEqual(['My life away'])
  await rename(`${dir} away`, dir)
  await v.write('tasks', text([row('a'), row('b')]))
  expect((await again()).tables.tasks).toHaveLength(2)
})
it('puts together what two computers changed: the latest edit of each entry wins', async () => {
  const here = await make({ tasks: [row('a', 1), row('b', 1), row('c', 1)] }), { v: there } = await again()
  await there.write('tasks', text([row('a', 5, { name: 'there' }), row('b', 1), row('c', 1, { name: 'c' }), row('new', 4)]))
  const news = await here.write('tasks', text([row('a', 3, { name: 'here' }), row('b', 9, { name: 'here' }), row('c', 1)]))
  expect(news.map(r => r.id).sort()).toEqual(['a', 'new'])
  expect(Object.fromEntries((await again()).tables.tasks.map(r => [r.id, r.name]))).toEqual({ a: 'there', b: 'here', c: 'c', new: 'new' })
  expect(Object.keys(await there.changes())).toEqual(['tasks'])
  expect(await there.changes()).toEqual({})
})
it('keeps a broken file from elsewhere aside, and saves', async () => {
  const v = await make({ tasks: [row('a')] })
  await writeFile(path.join(dir, 'data', 'tasks.json'), 'half a fi')
  await v.write('tasks', text([row('a'), row('b')]))
  expect((await again()).tables.tasks).toHaveLength(2)
  expect((await readdir(path.join(dir, 'copies'))).some(f => f.includes('unreadable tasks'))).toBe(true)
})
it('makes one copy a day, before the first change, that is a proper backup', async () => {
  const v = await make({ areas: [row('x', 1, { icon: '🌱', order: 0 })] })
  await v.write('areas', text([row('x', 2, { icon: '🌱', order: 0, name: 'Later that day' })]))
  time += 24 * 3_600_000
  await v.write('areas', text([row('x', 3, { icon: '🌱', order: 0, name: 'Next day' })]))
  expect(await v.copies()).toEqual(['2027-01-01', '2026-12-31'])
  const names = await Promise.all((await v.copies()).map(async c => parseBackup(await readFile(path.join(dir, 'copies', `${c}.json`), 'utf8')).tables.areas[0].name))
  expect(names).toEqual(['Later that day', 'x'])
})
it('keeps two weeks and one copy a month', async () => {
  const v = await make()
  for (let d = new Date(2026, 9, 5); d < new Date(2026, 11, 31); d.setDate(d.getDate() + 1)) { time = d.getTime() + 36e6; await v.write('tasks', '[]') }
  const left = await v.copies()
  expect(left).toHaveLength(17)
  expect(left.slice(-3)).toEqual(['2026-12-01', '2026-11-01', '2026-10-05'])
})
it('goes back exactly, deleted things included, and can return', async () => {
  const v = await make({ tasks: [row('a'), row('b')] })
  await v.write('tasks', text([row('a', 9, { deleted: true }), row('c', 9)]))
  await v.goBack('2026-12-31')
  expect((await again()).tables.tasks).toEqual([row('a'), row('b')])
  const { v: later } = await again(), before = (await later.copies()).find(c => c.includes('before'))
  await later.goBack(before)
  expect((await again()).tables.tasks.map(t => t.id)).toEqual(['a', 'c'])
  await expect(later.goBack('../../etc')).rejects.toMatchObject({ vault: 'no copy' })
})
it('goes back from a damaged vault, and keeps the damaged files', async () => {
  await make({ tasks: [row('a')] })
  await writeFile(path.join(dir, 'data', 'tasks.json'), 'broken'); await writeFile(path.join(dir, 'yagmi.json'), '')
  await new Vault(dir, now).goBack('2026-12-31')
  expect((await again()).tables.tasks).toEqual([row('a')])
  const aside = (await readdir(path.join(dir, 'copies'))).find(f => f.endsWith('damaged'))
  expect(await readFile(path.join(dir, 'copies', aside, 'tasks.json'), 'utf8')).toBe('broken')
})
it('keeps the entry of a picture whose file is gone, and accepts only pictures', async () => {
  const v = await make({ images: [{ id: 'pic', updatedAt: 1, deleted: false, data: DOT }] })
  await rm(path.join(dir, 'pictures', 'pic.png'))
  expect((await again()).tables.images).toEqual([{ id: 'pic', updatedAt: 1, deleted: false, data: null }])
  await expect(v.savePicture('../out', DOT)).rejects.toMatchObject({ vault: 'not a picture' })
  await expect(v.savePicture('p', 'data:text/html;base64,AAAA')).rejects.toMatchObject({ vault: 'not a picture' })
})
it('saves many changes at once in order', async () => {
  const v = await make()
  await Promise.all(Array.from({ length: 30 }, (_, i) => v.write('tasks', text(Array.from({ length: i + 1 }, (_, k) => row(`t${k}`))))))
  expect((await again()).tables.tasks).toHaveLength(30)
  expect((await readdir(path.join(dir, 'data'))).filter(f => f.endsWith('.saving'))).toEqual([])
})
it('opens a vault from before the journal, after keeping a copy of it', async () => {
  const v = await make({ notes: [row('n', 1, { text: 'Hello', pinned: false, createdAt: 1, editedAt: 1, link: null })], tasks: [row('a')] })
  const about = path.join(dir, 'yagmi.json')
  await writeFile(about, (await readFile(about, 'utf8')).replace(/"version": ?7/, '"version": 5'))
  for (const t of ['templates', 'entries']) await rm(path.join(dir, 'data', `${t}.json`), { force: true })
  const { tables } = await again()
  expect([tables.notes[0], tables.tasks[0].id, tables.templates, tables.entries]).toMatchObject([{ text: 'Hello', archived: null, trashed: null }, 'a', [], []])
  expect(JSON.parse(await readFile(about, 'utf8')).version).toBe(7)
  const copy = (await v.copies()).find(c => c.includes('before version 7')), kept = JSON.parse(await readFile(path.join(dir, 'copies', `${copy}.json`), 'utf8'))
  expect([kept.version, kept.notes[0].text]).toEqual([5, 'Hello'])
  // And the way back to that copy.
  const now2 = await again(); await now2.v.write('notes', text([])); await now2.v.goBack(copy)
  expect((await again()).tables.notes[0]).toMatchObject({ text: 'Hello', archived: null })
})
it('writes notes and journal as text files, and never touches files of others', async () => {
  const v = await make(), at = (...f) => path.join(dir, ...f), read = f => readFile(at(f), 'utf8')
  await v.writeTexts('notes', { 'A.md': 'one', 'Archive/B.md': 'two' })
  await v.writeTexts('journal', { '20260305-Wins.md': 'w' })
  expect([await read('notes/A.md'), await read('notes/Archive/B.md'), await read('journal/20260305-Wins.md')]).toEqual(['one', 'two', 'w'])
  await writeFile(at('notes', 'mine.md'), 'my own')
  await writeFile(at('notes', 'A.md'), 'changed by hand')
  await v.writeTexts('notes', { 'A.md': 'three' })
  const names = (await readdir(at('notes'))).sort()
  expect([await read('notes/A.md'), await read('notes/mine.md'), names.length, (await readdir(at('notes', 'Archive'))).length]).toEqual(['three', 'my own', 4, 0])
  expect(await read(`notes/${names.find(n => n.includes('changed elsewhere'))}`)).toBe('changed by hand')
  // Also after starting again, a file that isn't needed any more goes, unless it was changed.
  await writeFile(at('journal', '20260305-Wins.md'), 'more')
  const { v: w } = await again(); await w.writeTexts('notes', {}); await w.writeTexts('journal', {})
  expect([(await readdir(at('notes'))).includes('A.md'), await read('journal/20260305-Wins.md')]).toEqual([false, 'more'])
  for (const bad of ['../x.md', 'x.txt', '.md', 'Archive/../../x.md']) await expect(w.writeTexts('notes', { [bad]: 'x' })).rejects.toBeTruthy()
  await expect(w.writeTexts('data', { 'x.md': 'x' })).rejects.toBeTruthy()
})
it('opens a vault with a journal from before the archive, and refuses a damaged one', async () => {
  await make({ entries: [row('wins:2026-01-01', 1, { answers: { win1: 'x' } })], templates: [row('day-score', 1, { icon: '⭐' })] })
  const about = path.join(dir, 'yagmi.json'), old = (await readFile(about, 'utf8')).replace(/"version": ?7/, '"version": 6'), file = path.join(dir, 'data', 'entries.json'), good = await readFile(file, 'utf8')
  await writeFile(about, old); await rm(file); await expect(again()).rejects.toMatchObject({ vault: 'damaged' }); await writeFile(file, good)
  const { tables } = await again()
  expect([tables.entries[0], tables.templates[0].icon]).toMatchObject([{ answers: { win1: 'x' }, archived: false, trashed: null }, '📆'])
})
