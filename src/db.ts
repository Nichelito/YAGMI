import Dexie, { type Table, type Transaction } from 'dexie'
import {
  checkinId, DEFAULT_AREAS, levelFor, newer, parseBackup, TABLES, upgradeV1, upgradeV2, VERSION,
  type Area, type Checkin, type Data, type Goal, type GoalLog, type Habit, type Synced, type Task,
} from './logic'

const rewrite = (tables: string[], change: typeof upgradeV1) => async (tx: Transaction) => {
  const old = Object.fromEntries(await Promise.all(tables.map(async t => [t, await tx.table(t).toArray()] as const)))
  for (const [name, rows] of Object.entries(change(old))) await tx.table(name).bulkPut(rows)
}

// Deleted records stay as markers (deleted: true) so that a future sync can pass deletions on.
class Store extends Dexie {
  areas!: Table<Area, string>
  habits!: Table<Habit, string>
  checkins!: Table<Checkin, string>
  tasks!: Table<Task, string>
  goals!: Table<Goal, string>
  goalLogs!: Table<GoalLog, string>
  constructor() {
    super('yagmi')
    this.version(1).stores({ habits: 'id', checkins: 'id, habitId', tasks: 'id' })
    this.version(2).stores({ areas: 'id' }).upgrade(rewrite(['habits', 'checkins', 'tasks'], upgradeV1))
    this.version(3).stores({ goals: 'id', goalLogs: 'id' }).upgrade(rewrite(['areas', 'habits', 'checkins', 'tasks'], upgradeV2))
    this.on('populate', tx => { void tx.table('areas').bulkAdd(DEFAULT_AREAS) })
  }
}
export const db = new Store()

const everything = async () => Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await db.table(t).toArray()] as const))) as unknown as Data

export async function loadAll(): Promise<Data> {
  const d = await everything()
  const alive = <T extends Synced>(rows: T[]) => rows.filter(r => !r.deleted)
  const byOrder = <T extends { order: number; id: string }>(a: T, b: T) => a.order - b.order || a.id.localeCompare(b.id)
  const ids = (rows: Synced[]) => new Set(rows.map(r => r.id))
  const areas = alive(d.areas).sort(byOrder), habits = alive(d.habits).sort(byOrder)
  const goals = alive(d.goals).sort((a, b) => a.due.localeCompare(b.due)), tasks = alive(d.tasks).sort((a, b) => a.createdAt - b.createdAt)
  const A = ids(areas), H = ids(habits), G = ids(goals), P = ids(tasks.filter(t => t.isProject))
  // Links to something deleted read as "none", and come back if the deletion is undone.
  const known = (id: string | null, set: Set<string>) => (id && set.has(id) ? id : null)
  return {
    areas,
    habits: habits.map(h => ({ ...h, areaId: known(h.areaId, A) })),
    checkins: alive(d.checkins).filter(c => H.has(c.habitId)),
    tasks: tasks.map(t => ({ ...t, areaId: known(t.areaId, A), projectId: known(t.projectId, P), goalId: known(t.goalId, G) })),
    goals: goals.map(g => ({ ...g, areaId: known(g.areaId, A) })),
    goalLogs: alive(d.goalLogs).filter(l => G.has(l.goalId)),
  }
}

// Sortable by creation time, unique across devices.
const newId = () => `${Date.now().toString(36)}-${crypto.randomUUID()}`
const stamp = () => ({ updatedAt: Date.now(), deleted: false })
const edit = <T extends Synced>(table: Table<T, string>) => (id: string, change: Partial<T>) =>
  table.update(id, { ...change, updatedAt: Date.now() } as never)

export type HabitFields = Pick<Habit, 'name' | 'icon' | 'color' | 'areaId' | 'schedule' | 'measure'>
export const addHabit = (h: HabitFields & Pick<Habit, 'createdDay' | 'order'>) => db.habits.add({ ...h, id: newId(), ...stamp() })
export const editHabit = edit(db.habits)
/** Saves the order of all habits, and the area each one is in. Only touches what moved. */
export const arrangeHabits = (list: { id: string; areaId: string | null }[]) =>
  db.transaction('rw', db.habits, async () => {
    const now = new Map((await db.habits.toArray()).map(h => [h.id, h]))
    for (const [order, { id, areaId }] of list.entries()) {
      const h = now.get(id)
      if (h && (h.order !== order || h.areaId !== areaId)) await editHabit(id, { order, areaId })
    }
  })
/** Records a day: an amount for habits that count something, 1 or 0 for the others. */
export const record = (h: Habit, day: string, value: number) =>
  db.checkins.put({ id: checkinId(h.id, day), habitId: h.id, day, level: h.measure ? levelFor(h.measure, value) : 2, amount: h.measure ? value : null, updatedAt: Date.now(), deleted: value <= 0 })

export function addTask(t: Partial<Task> & { title: string }): string {
  const id = newId()
  void db.tasks.add({
    areaId: null, priority: 0, day: null, span: 'day', start: null, minutes: 60, doneDay: null, isProject: false, projectId: null, goalId: null,
    ...t, createdAt: Date.now(), id, ...stamp(),
  })
  return id
}
export const editTask = edit(db.tasks)
/** Adds a step to a task, which makes that task a project. */
export async function addStep(project: Task, title: string) {
  if (!project.isProject) await editTask(project.id, { isProject: true, span: 'day', start: null })
  addTask({ title, projectId: project.id, areaId: project.areaId, goalId: project.goalId })
}
/** Deletes tasks, or brings them back. */
export const setDeleted = (ids: string[], deleted: boolean) => db.transaction('rw', db.tasks, async () => { for (const id of ids) await editTask(id, { deleted }) })

export type GoalFields = Omit<Goal, keyof Synced | 'createdDay'>
export const addGoal = (g: GoalFields & { createdDay: string }) => db.goals.add({ ...g, id: newId(), ...stamp() })
export const editGoal = edit(db.goals)
export const logGoal = (goalId: string, day: string, value: number) => db.goalLogs.put({ id: `${goalId}:${day}`, goalId, day, value, ...stamp() })

export const addArea = (name: string, icon: string, order: number) => db.areas.add({ id: newId(), name, icon, order, ...stamp() })
export const editArea = edit(db.areas)

export const exportBackup = async () =>
  JSON.stringify({ app: 'yagmi', version: VERSION, exportedAt: new Date().toISOString(), ...(await everything()) }, null, 2)

/** Merges a backup into what is here. Returns how many records changed. */
export async function importBackup(text: string): Promise<number> {
  const b = parseBackup(text)
  return db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    let changed = 0
    for (const t of TABLES) {
      const rows = newer<Synced>(await db.table(t).toArray(), b[t])
      await db.table(t).bulkPut(rows)
      changed += rows.length
    }
    return changed
  })
}
/** For a task that was never given a name: leaves no trace. */
export const discardTask = (id: string) => db.tasks.delete(id)
