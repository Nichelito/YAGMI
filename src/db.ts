import Dexie, { type Table } from 'dexie'
import { checkinId, DEFAULT_AREAS, newer, parseBackup, upgradeV1, type Area, type Checkin, type Data, type Habit, type Level, type Synced, type Task } from './logic'

// Deleted records stay as markers (deleted: true) so that a future sync can pass deletions on.
class Store extends Dexie {
  areas!: Table<Area, string>
  habits!: Table<Habit, string>
  checkins!: Table<Checkin, string>
  tasks!: Table<Task, string>
  constructor() {
    super('yagmi')
    this.version(1).stores({ habits: 'id', checkins: 'id, habitId', tasks: 'id' })
    this.version(2).stores({ areas: 'id' }).upgrade(async tx => {
      const [habits, checkins, tasks] = await Promise.all(['habits', 'checkins', 'tasks'].map(t => tx.table(t).toArray()))
      const next = upgradeV1({ habits, checkins, tasks })
      for (const [name, rows] of Object.entries(next)) await tx.table(name).bulkPut(rows as object[])
    })
    this.on('populate', tx => { void tx.table('areas').bulkAdd(DEFAULT_AREAS) })
  }
}
export const db = new Store()

const alive = <T extends Synced>(rows: T[]) => rows.filter(r => !r.deleted)
const byOrder = <T extends { order: number; id: string }>(a: T, b: T) => a.order - b.order || a.id.localeCompare(b.id)
const everything = () => Promise.all([db.areas.toArray(), db.habits.toArray(), db.checkins.toArray(), db.tasks.toArray()])

export async function loadAll(): Promise<Data> {
  const [a, h, c, t] = await everything()
  const areas = alive(a).sort(byOrder), habits = alive(h).sort(byOrder)
  const areaIds = new Set(areas.map(x => x.id)), habitIds = new Set(habits.map(x => x.id))
  // Things in a deleted area show up without one, and come back if the deletion is undone.
  const known = <T extends { areaId: string | null }>(x: T): T => (x.areaId && !areaIds.has(x.areaId) ? { ...x, areaId: null } : x)
  return {
    areas,
    habits: habits.map(known),
    checkins: alive(c).filter(x => habitIds.has(x.habitId)),
    tasks: alive(t).sort((x, y) => x.createdAt - y.createdAt).map(known),
  }
}

// Sortable by creation time, unique across devices.
const newId = () => `${Date.now().toString(36)}-${crypto.randomUUID()}`
const fresh = () => ({ id: newId(), updatedAt: Date.now(), deleted: false })
const edit = <T extends Synced>(table: Table<T, string>) => (id: string, change: Partial<T>) =>
  table.update(id, { ...change, updatedAt: Date.now() } as never)

export type HabitFields = Pick<Habit, 'name' | 'icon' | 'color' | 'areaId' | 'schedule' | 'levels'>
export const addHabit = (h: HabitFields & Pick<Habit, 'createdDay' | 'order'>) => db.habits.add({ ...h, ...fresh(), dreamId: null })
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

export const setCheckin = (h: Habit, day: string, level: Level | 0) =>
  db.checkins.put({
    id: checkinId(h.id, day), habitId: h.id, day, level: level || 2,
    amount: level && h.levels ? h.levels.amounts[level - 1] : null, updatedAt: Date.now(), deleted: !level,
  })

export const addTask = (title: string, day: string, areaId: string | null) =>
  db.tasks.add({ ...fresh(), title, day, areaId, doneDay: null, projectId: null, createdAt: Date.now() })
export const editTask = edit(db.tasks)

export const addArea = (name: string, icon: string, order: number) => db.areas.add({ ...fresh(), name, icon, order })
export const editArea = edit(db.areas)

export async function exportBackup(): Promise<string> {
  const [areas, habits, checkins, tasks] = await everything()
  return JSON.stringify({ app: 'yagmi', version: 2, exportedAt: new Date().toISOString(), areas, habits, checkins, tasks }, null, 2)
}

/** Merges a backup into what is here. Returns how many records changed. */
export async function importBackup(text: string): Promise<number> {
  const b = parseBackup(text)
  return db.transaction('rw', [db.areas, db.habits, db.checkins, db.tasks], async () => {
    let changed = 0
    const merge = async <T extends Synced>(table: Table<T, string>, incoming: T[]) => {
      const rows = newer(await table.toArray(), incoming)
      await table.bulkPut(rows)
      changed += rows.length
    }
    await merge(db.areas, b.areas); await merge(db.habits, b.habits)
    await merge(db.checkins, b.checkins); await merge(db.tasks, b.tasks)
    return changed
  })
}
