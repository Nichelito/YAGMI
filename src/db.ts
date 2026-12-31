import Dexie, { type Table, type Transaction } from 'dexie'
import {
  anchorFor, checkMeasure, COLORS, DEFAULT_AREAS, firstWeekday, levelFor, newer, nextStage, openUnder, parseBackup, relinked, replan, ruleNow, ruleOn, setFeed, TABLES, unlinked, upgradeV1, upgradeV2, upgradeV3, upgradeV4, VERSION, withRule,
  type Area, type Checkin, type Data, type Goal, type GoalLog, type Habit, type Image, type Link, type Look, type Moment, type Note, type NoteLink, type Profile, type RawData, type Rule, type Synced, type TableName, type Task, type Vision,
} from './logic'
import { adoptPrefs, getPrefs } from './prefs'

const readRaw = async (tx: Transaction, tables: string[]): Promise<RawData> => Object.fromEntries(await Promise.all(tables.map(async t => [t, await tx.table(t).toArray()] as const)))
const writeRaw = async (tx: Transaction, data: RawData) => { for (const [name, rows] of Object.entries(data)) await tx.table(name).bulkPut(rows) }
const V2 = ['areas', 'habits', 'checkins', 'tasks'], V3 = [...V2, 'goals', 'goalLogs'], V4 = [...V3, 'visions', 'images', 'profile']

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
  /** A backup made by the app itself just before it changed the data to a new version. */
  safety!: Table<{ id: string; day: string; text: string }, string>
  constructor() {
    super('yagmi')
    this.version(1).stores({ habits: 'id', checkins: 'id, habitId', tasks: 'id' })
    this.version(2).stores({ areas: 'id' }).upgrade(async tx => writeRaw(tx, upgradeV1(await readRaw(tx, ['habits', 'checkins', 'tasks']))))
    this.version(3).stores({ goals: 'id', goalLogs: 'id' }).upgrade(async tx => writeRaw(tx, upgradeV2(await readRaw(tx, V2))))
    this.version(4).stores({ visions: 'id', images: 'id', profile: 'id', safety: 'id' }).upgrade(async tx => {
      const old = await readRaw(tx, V3)
      await tx.table('safety').put({ id: 'before-4', day: new Date().toISOString().slice(0, 10), text: JSON.stringify({ app: 'yagmi', version: 3, ...old }) })
      await writeRaw(tx, upgradeV3(old))
    })
    this.version(5).stores({ notes: 'id' }).upgrade(async tx => {
      const old = await readRaw(tx, V4)
      await tx.table('safety').put({ id: 'before-5', day: new Date().toISOString().slice(0, 10), text: JSON.stringify({ app: 'yagmi', version: 4, ...old }) })
      await writeRaw(tx, upgradeV4(old))
    })
    this.on('populate', tx => { void tx.table('areas').bulkAdd(DEFAULT_AREAS) })
  }
}
export const db = new Store()

export async function loadAll(): Promise<Data> {
  const names = TABLES.filter(t => t !== 'images')
  const d = Object.fromEntries(await Promise.all(names.map(async t => [t, await db.table(t).toArray()] as const))) as unknown as Omit<Data, 'pastHabits' | 'profile'> & { profile: Profile[] }
  const alive = <T extends Synced>(rows: T[]) => rows.filter(r => !r.deleted)
  const byOrder = <T extends { order: number; id: string }>(a: T, b: T) => a.order - b.order || a.id.localeCompare(b.id)
  const ids = (rows: Synced[]) => new Set(rows.map(r => r.id))
  const areas = alive(d.areas).sort(byOrder), A = ids(areas)
  // Links to something deleted read as "none", and come back if the deletion is undone.
  const known = (id: string | null, set: Set<string>) => (id && set.has(id) ? id : null)
  const visions = alive(d.visions).sort(byOrder).map(v => ({ ...v, areaId: known(v.areaId, A) })), V = ids(visions)
  const goals = alive(d.goals).sort((a, b) => a.due.localeCompare(b.due)).map(g => ({ ...g, areaId: known(g.areaId, A), visionId: known(g.visionId, V) })), G = ids(goals)
  const tasks = alive(d.tasks).sort((a, b) => a.createdAt - b.createdAt), P = ids(tasks.filter(t => t.isProject))
  const linked = <T extends Look & Link>(x: T): T => ({ ...x, areaId: known(x.areaId, A), visionId: known(x.visionId, V), goalId: known(x.goalId, G) })
  const habits = alive(d.habits).sort(byOrder).map(linked), pastHabits = d.habits.filter(h => h.deleted && h.endDay), H = ids([...habits, ...pastHabits])
  return {
    areas, visions, goals, habits, pastHabits,
    checkins: alive(d.checkins).filter(c => H.has(c.habitId)),
    tasks: tasks.map(t => ({ ...linked(t), projectId: known(t.projectId, P) })),
    goalLogs: alive(d.goalLogs).filter(l => G.has(l.goalId)),
    profile: d.profile.find(p => !p.deleted) ?? null, notes: alive(d.notes).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.editedAt - a.editedAt),
  }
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

export function addTask(t: Partial<Task> & { title: string }): string {
  const id = newId()
  void db.tasks.add({
    icon: '', color: '', areaId: null, visionId: null, goalId: null, override: false, priority: 0, day: null, span: 'day', start: null, minutes: 60, doneDay: null,
    isProject: false, persistent: false, projectId: null, frog: null, missed: [], createdAt: Date.now(), ...t, id, ...stamp(),
  })
  return id
}
export const editTask = (t: Task, change: Partial<Task>, today: string) => edit(db.tasks)(t.id, replan(t, change, today))
export const saveTask = (id: string, change: Partial<Task>) => edit(db.tasks)(id, change)
export const setFrogs = (changes: { id: string; frog: string | null }[]) => db.transaction('rw', db.tasks, async () => { for (const { id, frog } of changes) await edit(db.tasks)(id, { frog }) })
/** Adds a step to a task, which makes that task a project. */
export async function addStep(project: Task, title: string) {
  if (!project.isProject) await edit(db.tasks)(project.id, { isProject: true, span: 'day', start: null, projectId: null })
  addTask({ title, projectId: project.id })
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
    steps.filter(s => !s.id && s.title.trim()).forEach((s, i) => addTask({ title: s.title.trim(), projectId, createdAt: Date.now() + i }))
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
  const tables = Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await db.table(t).toArray()] as const)))
  return JSON.stringify({ app: 'yagmi', version: VERSION, exportedAt: new Date().toISOString(), prefs: getPrefs(), ...tables })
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
