import Dexie, { liveQuery, type Table } from 'dexie'
import {
  anchorFor, checkMeasure, CLOCK, COLORS, DEFAULT_AREAS, draftOf, firstWeekday, goalAfter, habitAfter, levelFor, newer, nextStage, openUnder, parseBackup, readable, relinked, released, replan, routinesFrom, setHolidays, switchHoliday, templatesFrom, waitingChanges, waits, ruleNow, ruleOn, setFeed, TABLES, unlinked, VERSION, withRule,
  type Added, type Area, type Checkin, type Clock, type Data, type Entry, type Goal, type GoalLog, type Group, type Habit, type Holiday, type Image, type Link, type Look, type Moment, type Note, type NoteLink, type Pending, type Profile, type Routine, type Rule, type Sound, type Synced, type TableName, type Task, type Template, type TimeLog, type Vision,
} from './logic'
import { adoptPrefs, getPrefs } from './prefs'

// Deleted records stay as markers (deleted: true) so that a future sync can pass deletions on.
class Store extends Dexie {
  areas!: Table<Area, string>
  habits!: Table<Habit, string>
  checkins!: Table<Checkin, string>
  tasks!: Table<Task, string>
  goals!: Table<Goal, string>
  goalLogs!: Table<GoalLog, string>
  visions!: Table<Vision, string>
  images!: Table<Image, string>
  profile!: Table<Profile, string>
  notes!: Table<Note, string>
  templates!: Table<Template, string>
  entries!: Table<Entry, string>
  holidays!: Table<Holiday, string>
  clock!: Table<Clock, string>
  routines!: Table<Routine, string>
  groups!: Table<Group, string>
  timeLogs!: Table<TimeLog, string>
  sounds!: Table<Sound, string>
  constructor() {
    super('yagmi')
    // Data from before version 5 came from early tests. It isn't converted: the app starts empty instead.
    this.version(5).stores({ areas: 'id', habits: 'id', checkins: 'id, habitId', tasks: 'id', goals: 'id', goalLogs: 'id', visions: 'id', images: 'id', profile: 'id', notes: 'id' }).upgrade(async tx => {
      for (const t of ['areas', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs', 'visions', 'images', 'profile', 'notes']) await tx.table(t).clear()
      await tx.table('areas').bulkAdd(DEFAULT_AREAS)
    })
    this.version(6).stores({ safety: null })
    // Version 6 of the data, see `upgrade` in logic/backup.ts.
    this.version(7).stores({ templates: 'id', entries: 'id' }).upgrade(tx => tx.table('notes').toCollection().modify(n => { n.archived ??= null; n.trashed ??= null }))
    // Version 7 of the data.
    this.version(8).upgrade(async tx => {
      await tx.table('entries').toCollection().modify(e => { e.archived ??= false; e.trashed ??= null })
      await tx.table('templates').where('id').equals('day-score').modify(t => { if (t.icon === '⭐') t.icon = '📆' })
    })
    // Version 8 of the data: timers, pending tasks and holiday mode.
    this.version(9).stores({ holidays: 'id', clock: 'id', routines: 'id', groups: 'id', timeLogs: 'id', sounds: 'id' }).upgrade(tx => tx.table('tasks').toCollection().modify(t => { t.pending ??= null; t.waited ??= [] }))
    this.on('populate', tx => { void tx.table('areas').bulkAdd(DEFAULT_AREAS) })
  }
}
export const db = new Store()

const SHOWN = TABLES.filter(t => t !== 'images' && t !== 'sounds')
type Rows = Omit<Data, 'pastHabits' | 'profile' | 'entryTrash' | 'clock'> & { profile: Profile[]; clock: Clock[] }

/** Makes something again only when what it is made from has changed. */
function keep() {
  let from: unknown[] | null = null, value: unknown
  return <T>(now: unknown[], make: () => T): T => {
    if (!from || now.some((x, i) => x !== from![i])) { value = make(); from = now }
    return value as T
  }
}
/** Puts the tables together. A list stays the very same one until something in it changes, so that nothing is worked out twice. */
function assembler(): (d: Rows) => Data {
  const alive = <T extends Synced>(rows: T[]) => rows.filter(r => !r.deleted)
  const byOrder = <T extends { order: number; id: string }>(a: T, b: T) => a.order - b.order || a.id.localeCompare(b.id)
  const ids = (rows: Synced[]) => new Set(rows.map(r => r.id))
  // Links to something deleted read as "none", and come back if the deletion is undone.
  const known = (id: string | null, set: Set<string>) => (id && set.has(id) ? id : null)
  const [a, v, g, h, p, c, t, l, me, n, m, e, on, off, hol, now, r, gr, tl] = Array.from({ length: 19 }, keep)
  return d => {
    const free = hol([d.holidays], () => alive(d.holidays).sort((x, y) => x.from.localeCompare(y.from)))
    // Before anything is worked out from it.
    setHolidays(free)
    const areas = a([d.areas], () => alive(d.areas).sort(byOrder)), A = () => ids(areas)
    const visions = v([d.visions, areas], () => { const all = A(); return alive(d.visions).sort(byOrder).map(x => ({ ...x, areaId: known(x.areaId, all) })) })
    const goals = g([d.goals, areas, visions], () => { const all = A(), V = ids(visions); return alive(d.goals).sort((x, y) => x.due.localeCompare(y.due)).map(x => ({ ...x, areaId: known(x.areaId, all), visionId: known(x.visionId, V) })) })
    const linked = () => { const all = A(), V = ids(visions), G = ids(goals); return <T extends Look & Link>(x: T): T => ({ ...x, areaId: known(x.areaId, all), visionId: known(x.visionId, V), goalId: known(x.goalId, G) }) }
    const habits = h([d.habits, areas, visions, goals], () => alive(d.habits).sort(byOrder).map(linked())), pastHabits = p([d.habits], () => d.habits.filter(x => x.deleted && x.endDay))
    const entries = e([d.entries, d.templates], () => {
      // An entry always has the icon and the colour its template has now, even if that one was deleted.
      const looks = new Map([...d.templates, ...templatesFrom(d.templates)].map(x => [x.id, x]))
      return alive(d.entries).map(x => { const t = looks.get(x.templateId); return t ? { ...x, icon: t.icon, color: t.color } : x }).sort((x, y) => y.day.localeCompare(x.day) || y.createdAt - x.createdAt)
    })
    return {
      areas, visions, goals, habits, pastHabits,
      checkins: c([d.checkins, d.habits], () => { const H = ids([...habits, ...pastHabits]); return alive(d.checkins).filter(x => H.has(x.habitId)) }),
      tasks: t([d.tasks, areas, visions, goals], () => { const tasks = alive(d.tasks).sort((x, y) => x.createdAt - y.createdAt), P = ids(tasks.filter(x => x.isProject)), link = linked(); return tasks.map(x => ({ ...link(x), projectId: known(x.projectId, P) })) }),
      goalLogs: l([d.goalLogs, goals], () => { const G = ids(goals); return alive(d.goalLogs).filter(x => G.has(x.goalId)) }),
      profile: me([d.profile], () => d.profile.find(x => !x.deleted) ?? null), notes: n([d.notes], () => alive(d.notes).sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.editedAt - x.editedAt)),
      templates: m([d.templates], () => templatesFrom(d.templates)),
      entries: on([entries], () => entries.filter(x => x.trashed === null)), entryTrash: off([entries], () => entries.filter(x => x.trashed !== null)),
      holidays: free, clock: now([d.clock], () => d.clock.find(x => x.id === CLOCK && !x.deleted) ?? null), routines: r([d.routines], () => routinesFrom(d.routines)), groups: gr([d.groups], () => alive(d.groups).sort(byOrder)),
      timeLogs: tl([d.timeLogs], () => alive(d.timeLogs).sort((x, y) => y.day.localeCompare(x.day) || (y.start ?? -1) - (x.start ?? -1) || y.createdAt - x.createdAt)),
    }
  }
}
export interface Loaded { data: Data | null; unreadable: number }
/**
 * Gives all data, and again whenever something changes. Only the tables that changed are read again. Entries that can't
 * be read are left out, never deleted. `data` is null when the browser doesn't let the app read or save anything.
 */
export function watchData(tell: (l: Loaded) => void): () => void {
  const rows: Record<string, Synced[]> = {}, bad: Record<string, number> = {}, assemble = assembler()
  let timer: ReturnType<typeof setTimeout> | undefined
  const ready = () => SHOWN.every(t => rows[t])
  const give = () => { timer = undefined; tell({ data: assemble(rows as unknown as Rows), unreadable: Object.values(bad).reduce((x, y) => x + y, 0) }) }
  const watching = SHOWN.map(t => liveQuery(() => db.table<Synced, string>(t).toArray()).subscribe({
    next: all => {
      rows[t] = all.filter(r => readable(t, r))
      bad[t] = all.length - rows[t].length
      // What changes together arrives together.
      if (ready()) timer ??= setTimeout(give)
    },
    error: () => { if (!ready()) tell({ data: null, unreadable: 0 }) },
  }))
  return () => { clearTimeout(timer); watching.forEach(w => w.unsubscribe()) }
}

/** Tells about everything that could not be saved, wherever it was asked for, unless that place dealt with it itself. */
export function watchFailures(tell: (outdated: boolean) => void): () => void {
  const names = Object.values(Dexie.errnames as Record<string, string>)
  const failed = (e: unknown) => { const name = (e as { name?: string } | null)?.name ?? ''; if (names.includes(name)) tell(name === Dexie.errnames.DatabaseClosed) }
  const rejected = (e: PromiseRejectionEvent) => failed(e.reason)
  addEventListener('unhandledrejection', rejected)
  // Dexie's own promises don't reach the browser's event. They end up here.
  const zone = (Dexie.Promise as unknown as { PSD: { global: boolean; onunhandled: (e: unknown) => void } }).PSD
  if (zone.global) zone.onunhandled = failed
  return () => removeEventListener('unhandledrejection', rejected)
}

// Sortable by creation time, unique across devices.
const newId = () => `${Date.now().toString(36)}-${crypto.randomUUID()}`
const stamp = () => ({ updatedAt: Date.now(), deleted: false })
const edit = <T extends Synced>(table: Table<T, string>) => (id: string, change: Partial<T>) => table.update(id, { ...change, updatedAt: Date.now() } as never)
const nextOrder = (rows: { order: number }[]) => Math.max(-1, ...rows.map(r => r.order)) + 1

// ---- Habits ----

export type HabitFields = Look & Link & { name: string; moment: Moment; feeding: boolean } & Omit<Rule, 'from'>
/** Creates a habit, or changes one. New rules count from today, so its past keeps the old ones. */
export async function saveHabit(old: Habit | null, f: HabitFields, today: string, order = 0): Promise<string> {
  const { must, every, measure, feeding, ...rest } = f, rule = { must, every, measure: measure && checkMeasure(measure, every) }
  const feeds = setFeed(old?.feeds ?? [], feeding ? f.goalId : null, today)
  if (old) { await edit(db.habits)(old.id, { ...rest, feeds, rules: withRule(old, rule, today) }); return old.id }
  return db.habits.add({ ...rest, id: newId(), ...stamp(), order, createdDay: today, endDay: null, rules: [{ ...rule, from: today }], feeds })
}
export const editHabit = edit(db.habits)
/** A deleted habit stays in the history, and its notes go to the archive with it. */
export const deleteHabit = (h: Habit, today: string) => editHabit(h.id, { deleted: true, endDay: today, feeds: setFeed(h.feeds, null, today) })
export const restoreHabit = (h: Habit) => editHabit(h.id, { deleted: false, endDay: null, feeds: h.feeds })
/** Saves the order of all habits, plus whatever else changed for the one that was moved. */
export const arrangeHabits = (ids: string[], moved?: { id: string; change: Partial<Habit> }) =>
  db.transaction('rw', db.habits, async () => {
    const now = new Map((await db.habits.toArray()).map(h => [h.id, h.order]))
    for (const [order, id] of ids.entries()) if (now.get(id) !== order) await editHabit(id, { order })
    if (moved) await editHabit(moved.id, moved.change)
  })
/** After the first day of the week changes: weekly habits follow, from today on. */
export const realignWeeks = (habits: Habit[], today: string) =>
  db.transaction('rw', db.habits, async () => {
    for (const h of habits) {
      const { from: _, ...r } = ruleNow(h)
      if (r.every.kind !== 'week') continue
      const anchor = anchorFor(r.every.days, firstWeekday())
      if (anchor !== r.every.anchor) await editHabit(h.id, { rules: withRule(h, { ...r, every: { ...r.every, anchor } }, today) })
    }
  })
export function checkinFor(h: Habit, day: string, value: number): Checkin {
  const m = ruleOn(h, day).measure
  return { id: `${h.id}:${day}`, habitId: h.id, day, level: !m ? 2 : m.per === 'total' ? 0 : levelFor(m, value), amount: m ? value : null, updatedAt: Date.now(), deleted: value <= 0 }
}
/** Records a day: an amount for habits that count something, 1 or 0 for the others. */
export const record = (h: Habit, day: string, value: number) => db.checkins.put(checkinFor(h, day, value))

// ---- Tasks and projects ----

/** Adds a task and gives its id, once it is saved. */
export const addTask = (t: Partial<Task> & { title: string }): Promise<string> =>
  db.tasks.add({
    icon: '', color: '', areaId: null, visionId: null, goalId: null, override: false, priority: 0, day: null, span: 'day', start: null, minutes: 60, doneDay: null,
    isProject: false, persistent: false, projectId: null, frog: null, missed: [], pending: null, waited: [], createdAt: Date.now(), ...t, id: newId(), ...stamp(),
  })
export const editTask = (t: Task, change: Partial<Task>, today: string) => edit(db.tasks)(t.id, replan(t, change, today))
export const saveTask = (id: string, change: Partial<Task>) => edit(db.tasks)(id, change)
export const setFrogs = (changes: { id: string; frog: string | null }[]) => db.transaction('rw', db.tasks, async () => { for (const { id, frog } of changes) await edit(db.tasks)(id, { frog }) })
/** Adds a step to a task, which makes that task a project. */
export async function addStep(project: Task, title: string) {
  if (!project.isProject) await edit(db.tasks)(project.id, { isProject: true, span: 'day', start: null, projectId: null })
  await addTask({ title, projectId: project.id })
}
/** Deletes tasks, or brings them back. */
/** Notes go to the trash with what they belong to, and come back with it. */
async function takeNotes(ids: string[], deleted: boolean) {
  const all = await db.notes.filter(n => !!n.link && ids.includes(n.link.id) && !n.deleted).toArray(), now = Date.now()
  for (const n of all) if (deleted ? n.trashed === null : n.trashed !== null && now - n.trashed < 60_000) await edit(db.notes)(n.id, { trashed: deleted ? now : null })
}
export const setDeleted = (ids: string[], deleted: boolean) => db.transaction('rw', db.tasks, db.notes, async () => { for (const id of ids) await edit(db.tasks)(id, { deleted }); await takeNotes(ids, deleted) })
/** Deletes a goal or a vision, or takes that back. */
export const dropItem = (table: 'goals' | 'visions', id: string, deleted: boolean) => db.transaction('rw', db[table], db.notes, async () => { await db.table(table).update(id, { deleted, updatedAt: Date.now() }); await takeNotes([id], deleted) })
/** Saves the steps of a project as they were left in its form: renamed, added or taken out. */
export const saveSteps = (projectId: string, old: Task[], steps: { id: string | null; title: string }[]) =>
  db.transaction('rw', db.tasks, async () => {
    for (const s of old) {
      const now = steps.find(x => x.id === s.id)
      if (!now?.title.trim()) await edit(db.tasks)(s.id, { deleted: true })
      else if (now.title.trim() !== s.title) await edit(db.tasks)(s.id, { title: now.title.trim() })
    }
    // A moment apart each, so that they stay in the order they were written.
    await Promise.all(steps.filter(s => !s.id && s.title.trim()).map((s, i) => addTask({ title: s.title.trim(), projectId, createdAt: Date.now() + i })))
  })

// ---- Goals and visions ----

export type GoalFields = Look & Pick<Goal, 'name' | 'visionId' | 'override' | 'unit' | 'from' | 'target' | 'due'>
export const saveGoal = (old: Goal | null, f: GoalFields, habits: Habit[], today: string): Promise<string> =>
  db.transaction('rw', db.goals, db.habits, async () => {
    if (!old) return db.goals.add({ ...f, id: newId(), ...stamp(), createdDay: today, doneDay: null, doneValue: null, stages: [] })
    await edit(db.goals)(old.id, f)
    // Habits that feed the goal share its unit, so a new name for it applies to them as well.
    if (old.unit !== f.unit) for (const h of habits) {
      if (!h.feeds.some(x => x.goalId === old.id && !x.to)) continue
      await editHabit(h.id, { rules: h.rules.map(r => (r.measure?.unit === old.unit ? { ...r, measure: { ...r.measure, unit: f.unit } } : r)) })
    }
    return old.id
  })
export const editGoal = edit(db.goals)
export const logGoal = (goalId: string, day: string, value: number, fed: number) => db.goalLogs.put({ id: `${goalId}:${day}`, goalId, day, value, fed, ...stamp() })
export const reopenGoal = (g: Goal) => editGoal(g.id, { doneDay: null, doneValue: null })
/** Gives a goal its next target. What was reached stays in its history. */
export const goFurther = (g: Goal, f: { target: number; due: string }, at: { value: number; fed: number }, today: string) =>
  db.transaction('rw', db.goals, db.goalLogs, async () => {
    await editGoal(g.id, { ...nextStage(g, at.value, today), ...f, doneDay: null, doneValue: null })
    await logGoal(g.id, today, at.value, at.fed)
  })
/** Changes things in several tables at once. Returns a way to undo all of it. */
async function changeAll(changes: { table: 'visions' | 'goals' | 'habits' | 'tasks'; old: Synced; change: object }[]): Promise<() => void> {
  const run = (list: { table: string; id: string; change: object }[]) =>
    db.transaction('rw', db.visions, db.goals, db.habits, db.tasks, async () => { for (const c of list) await edit(db.table(c.table) as Table<Synced, string>)(c.id, c.change) })
  await run(changes.map(c => ({ table: c.table, id: c.old.id, change: c.change })))
  const back = changes.map(({ table, old, change }) => ({ table, id: old.id, change: Object.fromEntries(Object.keys(change).map(k => [k, old[k as keyof Synced]])) }))
  return () => void run(back)
}
type Under = ReturnType<typeof openUnder>
const underList = (u: Under) => [...u.goals.map(x => ({ table: 'goals' as const, old: x })), ...u.habits.map(x => ({ table: 'habits' as const, old: x })), ...u.tasks.map(x => ({ table: 'tasks' as const, old: x }))]
/** Completes a goal or a vision. What is still open stays, without the link. */
export const completeGoal = (g: Goal, value: number, data: Data, today: string) =>
  changeAll([{ table: 'goals', old: g, change: { doneDay: today, doneValue: value } }, ...underList(openUnder(data, { goalId: g.id })).map(x => ({ ...x, change: unlinked(data, x.old, today) }))])
export const completeVision = (v: Vision, data: Data, today: string) =>
  changeAll([{ table: 'visions', old: v, change: { doneDay: today } }, ...underList(openUnder(data, { visionId: v.id })).map(x => ({ ...x, change: unlinked(data, x.old, today) }))])
/** Links things to another goal or vision. */
export const moveAll = (u: Under, to: { visionId: string | null; goalId: string | null }, data: Data, today: string) =>
  changeAll(underList(u).map(x => ({ ...x, change: relinked(data, x.old, to, today) })))

export type VisionFields = Pick<Vision, 'name' | 'text' | 'icon' | 'color' | 'areaId' | 'image'>
export const saveVision = async (old: Vision | null, f: VisionFields, visions: Vision[], today: string): Promise<string> => {
  if (old) { await edit(db.visions)(old.id, f); return old.id }
  return db.visions.add({ ...f, id: newId(), ...stamp(), order: nextOrder(visions), createdDay: today, doneDay: null })
}
export const editVision = edit(db.visions)
export async function addImage(data: string): Promise<string> {
  const id = newId()
  await db.images.add({ id, data, ...stamp() })
  return id
}
/** A picture nobody uses any more only takes up space. */
export const dropImage = (id: string) => db.images.put({ id, data: '', updatedAt: Date.now(), deleted: true })
export const saveProfile = (old: Profile | null, f: Partial<Profile>) => db.profile.put({ name: '', statement: '', text: '', icon: '🌟', color: COLORS[4], image: null, ...old, ...f, id: 'me', ...stamp() })

export const addArea = (name: string, icon: string, areas: Area[]) => db.areas.add({ id: newId(), name, icon, order: nextOrder(areas), ...stamp() })
export const editArea = edit(db.areas)

// ---- Notes ----

const blankNote = (text: string, link: NoteLink | null): Note => { const now = Date.now(); return { id: newId(), text, pinned: false, createdAt: now, editedAt: now, link, archived: null, trashed: null, ...stamp() } }
export function addNote(): string {
  const n = blankNote('', null)
  void db.notes.add(n)
  return n.id
}
export const writeNote = (id: string, text: string) => edit(db.notes)(id, { text, editedAt: Date.now() })
export const pinNote = (n: Note) => edit(db.notes)(n.id, { pinned: !n.pinned })
export const archiveNote = (id: string, archived: boolean) => edit(db.notes)(id, { archived })
export const trashNote = (id: string, trashed = true) => edit(db.notes)(id, { trashed: trashed ? Date.now() : null })
/** Gone for good. Only an empty marker stays, so that another computer learns about it. */
const erase = (ids: string[]) => db.transaction('rw', db.notes, async () => { for (const id of ids) await edit(db.notes)(id, { deleted: true, text: '' }) })
export const eraseNotes = (notes: Note[]) => erase(notes.map(n => n.id))
export const TRASH_DAYS = 30
export const emptyOldTrash = async () => {
  const before = Date.now() - TRASH_DAYS * 864e5, old = await db.notes.filter(n => !n.deleted && typeof n.trashed === 'number' && n.trashed < before).primaryKeys()
  if (old.length) await erase(old)
  const gone = await db.entries.filter(e => !e.deleted && typeof e.trashed === 'number' && e.trashed < before).toArray()
  if (gone.length) await eraseEntries(gone)
}
/** A note that was never written leaves no trace. */
export const discardNote = (id: string) => db.notes.delete(id)
/** Writes a note on something: a new one without `id`. Left without text, it goes. */
export async function attachNote(link: NoteLink, text: string, id: string | null = null) {
  const clean = text.trimEnd()
  if (id) await (clean.trim() ? writeNote(id, clean) : edit(db.notes)(id, { deleted: true, text: '' }))
  else if (clean.trim()) await db.notes.add(blankNote(clean, link))
}

// ---- Journal ----

export const saveEntry = (e: Entry) => db.entries.put({ ...e, ...stamp() })
/** A new entry needs an id of its own when the usual one is taken by one in the trash. */
export const freshEntry = (t: Template, day: string, data: Data): Entry => { const e = draftOf(t, day, Date.now()); return data.entryTrash.some(x => x.id === e.id) ? { ...e, id: `${e.id}:${newId()}` } : e }
export const archiveEntry = (id: string, archived = true) => db.entries.update(id, { archived, updatedAt: Date.now() })
export const trashEntry = (id: string, trashed = true) => db.entries.update(id, { trashed: trashed ? Date.now() : null, updatedAt: Date.now() })
/** Takes an entry out of the trash, unless there is another one for its day by now. */
export const restoreEntry = (e: Entry) => db.transaction('rw', db.entries, async () => {
  if (await db.entries.filter(x => x.id !== e.id && x.templateId === e.templateId && x.day === e.day && !x.deleted && x.trashed === null).count()) return false
  await trashEntry(e.id, false)
  return true
})
/** Gone for good. Only an empty marker stays, so that another computer learns about it. */
export const eraseEntries = (all: Entry[]) => db.transaction('rw', db.entries, async () => { for (const e of all) await db.entries.update(e.id, { deleted: true, answers: {}, updatedAt: Date.now() }) })
export const saveTemplate = (t: Template) => db.templates.put({ ...t, ...stamp() })
export const newTemplateId = newId
/** Gone for good. Its entries have their own copy of the questions, and keep the colour and the icon from here. */
export const deleteTemplate = (t: Template) => db.templates.put({ ...t, subtitle: '', description: '', questions: t.questions.slice(0, 1).map(q => ({ ...q, text: '', hint: '', more: '' })), updatedAt: Date.now(), deleted: true })
/** Back to how it came with the app. */
export const resetTemplate = (id: string) => db.templates.delete(id)

// ---- Pending ----

/** Lets something wait, or ends that with null. The frogs of a project that waits are given back. */
export const setPending = (t: Task, p: Omit<Pending, 'since'> | null, tasks: Task[], today: string) =>
  db.transaction('rw', db.tasks, async () => {
    await edit(db.tasks)(t.id, p ? waits(t, p, today) : released(t, today))
    if (p && t.isProject) for (const s of tasks) if (s.projectId === t.id && s.frog && !s.doneDay) await edit(db.tasks)(s.id, { frog: null })
  })
/** Opens what no longer has to wait, and gives back what it opened. */
export async function settleWaiting(data: Data, today: string): Promise<Task[]> {
  const all = waitingChanges(data, today)
  if (all.length) await db.transaction('rw', db.tasks, async () => { for (const c of all) await edit(db.tasks)(c.task.id, c.change) })
  return all.filter(c => c.free).map(c => c.task)
}

// ---- Holiday mode ----

export async function pressHoliday(list: Holiday[], today: string) {
  const { id, change } = switchHoliday(list, today, newId()), old = await db.holidays.get(id)
  await db.holidays.put({ from: today, to: null, deleted: false, ...old, ...change, id, updatedAt: Date.now() })
}

// ---- Timers ----

/** The clock as it is now, or null once it is done with. */
export const saveClock = (c: Clock | null) => (c ? db.clock.put({ ...c, ...stamp() }) : db.clock.update(CLOCK, { deleted: true, updatedAt: Date.now() }))
export const newLogId = newId
/** Writes a log, or takes it away, together with what that changes in habits and goals. All of it or nothing. */
export const saveLog = (log: TimeLog, adds: Added[], data: Data, today: string, done: { clock?: boolean; remove?: boolean } = {}) =>
  db.transaction('rw', db.timeLogs, db.checkins, db.goalLogs, db.clock, async () => {
    for (const a of adds) {
      const h = a.link.table === 'habits' && data.habits.find(x => x.id === a.link.id), g = a.link.table === 'goals' && data.goals.find(x => x.id === a.link.id)
      if (h) await record(h, a.day, habitAfter(data, h, a))
      if (g) for (const l of goalAfter(data, g, a, today)) await logGoal(g.id, l.day, l.value, l.fed)
    }
    await db.timeLogs.put({ ...log, updatedAt: Date.now(), deleted: !!done.remove })
    if (done.clock) await saveClock(null)
  })
export const saveRoutine = (r: Routine) => db.routines.put({ ...r, ...stamp() })
export const newRoutineId = newId
export const deleteRoutine = (r: Routine) => db.routines.put({ ...r, updatedAt: Date.now(), deleted: true })
export const resetRoutine = (id: string) => db.routines.delete(id)
/** Puts routines in a new order, and the one that was moved into its group. */
export const arrangeRoutines = (all: Routine[], ids: string[], moved?: { id: string; groupId: string | null }) =>
  db.transaction('rw', db.routines, async () => {
    for (const [order, id] of ids.entries()) {
      const r = all.find(x => x.id === id)!, groupId = moved?.id === id ? moved.groupId : r.groupId
      if (r.order !== order || r.groupId !== groupId) await saveRoutine({ ...r, order, groupId })
    }
  })
export const addGroup = (name: string, icon: string, groups: Group[]) => db.groups.add({ id: newId(), name, icon, order: nextOrder(groups), ...stamp() })
export const editGroup = edit(db.groups)
/** A group goes, its routines stay. Gives back a way to undo it. */
export async function deleteGroup(g: Group, routines: Routine[]): Promise<() => void> {
  const inside = routines.filter(r => r.groupId === g.id), set = (deleted: boolean) => db.transaction('rw', db.groups, db.routines, async () => { await editGroup(g.id, { deleted }); for (const r of inside) await saveRoutine({ ...r, groupId: deleted ? null : g.id }) })
  await set(true)
  return () => void set(false)
}
export async function addSound(name: string, data: string): Promise<string> { const id = newId(); await db.sounds.add({ id, name, data, ...stamp() }); return id }
export const deleteSound = (id: string) => db.sounds.update(id, { deleted: true, data: '', updatedAt: Date.now() })

// ---- Backup ----

export async function exportBackup(): Promise<string> {
  const tables: Record<string, unknown[]> = {}, unreadable: Record<string, unknown[]> = {}
  for (const t of TABLES) {
    const all: unknown[] = await db.table(t).toArray(), bad = all.filter(r => !readable(t, r))
    tables[t] = all.filter(r => !bad.includes(r))
    if (bad.length) unreadable[t] = bad
  }
  // What the app can't read goes along separately, so that it isn't lost and the rest can still be loaded.
  return JSON.stringify({ app: 'yagmi', version: VERSION, exportedAt: new Date().toISOString(), prefs: getPrefs(), ...tables, ...(Object.keys(unreadable).length && { unreadable }) })
}
/** Merges a backup into what is here. Returns how many records changed. */
export async function importBackup(text: string): Promise<number> {
  const { tables, prefs } = parseBackup(text)
  const changed = await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    let n = 0
    for (const t of TABLES as readonly TableName[]) {
      const rows = newer<Synced>(await db.table(t).toArray(), tables[t])
      await db.table(t).bulkPut(rows)
      n += rows.length
    }
    return n
  })
  adoptPrefs(prefs)
  return changed
}
/** Connects a habit to a goal from the goal's side: it counts towards it, in the goal's unit. */
export const connectHabit = (h: Habit, g: Goal, today: string) => {
  const { from: _, ...r } = ruleNow(h)
  return editHabit(h.id, { goalId: g.id, visionId: null, feeds: setFeed(h.feeds, g.id, today), rules: r.measure ? withRule(h, { ...r, measure: { ...r.measure, unit: g.unit } }, today) : h.rules })
}
