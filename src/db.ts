import Dexie, { liveQuery, type Table } from 'dexie'
import {
  anchorFor, checkMeasure, COLORS, DEFAULT_AREAS, firstWeekday, levelFor, newer, nextStage, openUnder, parseBackup, readable, relinked, replan, ruleNow, ruleOn, setFeed, TABLES, unlinked, VERSION, withRule,
  type Area, type Checkin, type Data, type Goal, type GoalLog, type Habit, type Image, type Link, type Look, type Moment, type Note, type NoteLink, type Profile, type Rule, type Synced, type TableName, type Task, type Vision,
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
  constructor() {
    super('yagmi')
    // Data from before version 5 came from early tests. It isn't converted: the app starts empty instead.
    this.version(5).stores({ areas: 'id', habits: 'id', checkins: 'id, habitId', tasks: 'id', goals: 'id', goalLogs: 'id', visions: 'id', images: 'id', profile: 'id', notes: 'id' }).upgrade(async tx => {
      for (const t of TABLES) await tx.table(t).clear()
      await tx.table('areas').bulkAdd(DEFAULT_AREAS)
    })
    this.version(6).stores({ safety: null })
    this.on('populate', tx => { void tx.table('areas').bulkAdd(DEFAULT_AREAS) })
  }
}
export const db = new Store()

const SHOWN = TABLES.filter(t => t !== 'images')
type Rows = Omit<Data, 'pastHabits' | 'profile'> & { profile: Profile[] }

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
  const [a, v, g, h, p, c, t, l, me, n] = Array.from({ length: 10 }, keep)
  return d => {
    const areas = a([d.areas], () => alive(d.areas).sort(byOrder)), A = () => ids(areas)
    const visions = v([d.visions, areas], () => { const all = A(); return alive(d.visions).sort(byOrder).map(x => ({ ...x, areaId: known(x.areaId, all) })) })
    const goals = g([d.goals, areas, visions], () => { const all = A(), V = ids(visions); return alive(d.goals).sort((x, y) => x.due.localeCompare(y.due)).map(x => ({ ...x, areaId: known(x.areaId, all), visionId: known(x.visionId, V) })) })
    const linked = () => { const all = A(), V = ids(visions), G = ids(goals); return <T extends Look & Link>(x: T): T => ({ ...x, areaId: known(x.areaId, all), visionId: known(x.visionId, V), goalId: known(x.goalId, G) }) }
    const habits = h([d.habits, areas, visions, goals], () => alive(d.habits).sort(byOrder).map(linked())), pastHabits = p([d.habits], () => d.habits.filter(x => x.deleted && x.endDay))
    return {
      areas, visions, goals, habits, pastHabits,
      checkins: c([d.checkins, d.habits], () => { const H = ids([...habits, ...pastHabits]); return alive(d.checkins).filter(x => H.has(x.habitId)) }),
      tasks: t([d.tasks, areas, visions, goals], () => { const tasks = alive(d.tasks).sort((x, y) => x.createdAt - y.createdAt), P = ids(tasks.filter(x => x.isProject)), link = linked(); return tasks.map(x => ({ ...link(x), projectId: known(x.projectId, P) })) }),
      goalLogs: l([d.goalLogs, goals], () => { const G = ids(goals); return alive(d.goalLogs).filter(x => G.has(x.goalId)) }),
      profile: me([d.profile], () => d.profile.find(x => !x.deleted) ?? null), notes: n([d.notes], () => alive(d.notes).sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.editedAt - x.editedAt)),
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
    isProject: false, persistent: false, projectId: null, frog: null, missed: [], createdAt: Date.now(), ...t, id: newId(), ...stamp(),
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
export const setDeleted = (ids: string[], deleted: boolean) => db.transaction('rw', db.tasks, async () => { for (const id of ids) await edit(db.tasks)(id, { deleted }) })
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
export const saveVision = async (old: Vision | null, f: VisionFields, visions: Vision[], today: string) =>
  void (old ? await edit(db.visions)(old.id, f) : await db.visions.add({ ...f, id: newId(), ...stamp(), order: nextOrder(visions), createdDay: today, doneDay: null }))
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

export function addNote(): string {
  const id = newId(), now = Date.now()
  void db.notes.add({ id, text: '', pinned: false, createdAt: now, editedAt: now, link: null, ...stamp() })
  return id
}
export const writeNote = (id: string, text: string) => edit(db.notes)(id, { text, editedAt: Date.now() })
export const pinNote = (n: Note) => edit(db.notes)(n.id, { pinned: !n.pinned })
export const deleteNote = (id: string, deleted = true) => edit(db.notes)(id, { deleted })
/** A note that was never written leaves no trace. */
export const discardNote = (id: string) => db.notes.delete(id)
/** Writes the note that belongs to something. Without text there is no note. */
export const attachNote = (link: NoteLink, text: string) =>
  db.transaction('rw', db.notes, async () => {
    const id = `note:${link.id}`, old = await db.notes.get(id), now = Date.now(), clean = text.trimEnd()
    if (!old && !clean.trim()) return
    if (old && !old.deleted && old.text === clean) return
    await db.notes.put({ id, pinned: false, createdAt: now, ...old, link, text: clean, editedAt: now, ...stamp(), deleted: !clean.trim() })
  })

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
