import Dexie, { type Table } from 'dexie'
import { checkinId, newer, parseBackup, type Checkin, type Data, type Habit, type Synced, type Task } from './logic'

// Deleted records stay as markers (deleted: true) so that a future sync can pass deletions on.
class Store extends Dexie {
  habits!: Table<Habit, string>
  checkins!: Table<Checkin, string>
  tasks!: Table<Task, string>
  constructor() {
    super('yagmi')
    this.version(1).stores({ habits: 'id', checkins: 'id, habitId', tasks: 'id' })
  }
}
export const db = new Store()

const alive = <T extends Synced>(rows: T[]) => rows.filter(r => !r.deleted)
export async function loadAll(): Promise<Data> {
  const [habits, checkins, tasks] = await Promise.all([db.habits.toArray(), db.checkins.toArray(), db.tasks.toArray()])
  const live = alive(habits).sort((a, b) => a.createdDay.localeCompare(b.createdDay) || a.id.localeCompare(b.id))
  const ids = new Set(live.map(h => h.id))
  return {
    habits: live,
    checkins: alive(checkins).filter(c => ids.has(c.habitId)),
    tasks: alive(tasks).sort((a, b) => a.createdAt - b.createdAt),
  }
}

// Sortable by creation time, unique across devices.
const newId = () => `${Date.now().toString(36)}-${crypto.randomUUID()}`

export const addHabit = (h: Pick<Habit, 'name' | 'color' | 'days' | 'createdDay'>) =>
  db.habits.add({ ...h, id: newId(), dreamId: null, updatedAt: Date.now(), deleted: false })
export const editHabit = (id: string, change: Partial<Habit>) =>
  db.habits.update(id, { ...change, updatedAt: Date.now() })

export const setCheckin = (habitId: string, day: string, done: boolean) =>
  db.checkins.put({ id: checkinId(habitId, day), habitId, day, updatedAt: Date.now(), deleted: !done })

export const addTask = (title: string, day: string) =>
  db.tasks.add({ id: newId(), title, day, doneDay: null, projectId: null, createdAt: Date.now(), updatedAt: Date.now(), deleted: false })
export const editTask = (id: string, change: Partial<Task>) =>
  db.tasks.update(id, { ...change, updatedAt: Date.now() })

export async function exportBackup(): Promise<string> {
  const [habits, checkins, tasks] = await Promise.all([db.habits.toArray(), db.checkins.toArray(), db.tasks.toArray()])
  return JSON.stringify({ app: 'yagmi', version: 1, exportedAt: new Date().toISOString(), habits, checkins, tasks }, null, 2)
}

/** Merges a backup into what is here. Returns how many records changed. */
export async function importBackup(text: string): Promise<number> {
  const b = parseBackup(text)
  return db.transaction('rw', db.habits, db.checkins, db.tasks, async () => {
    const h = newer(await db.habits.toArray(), b.habits)
    const c = newer(await db.checkins.toArray(), b.checkins)
    const t = newer(await db.tasks.toArray(), b.tasks)
    await db.habits.bulkPut(h); await db.checkins.bulkPut(c); await db.tasks.bulkPut(t)
    return h.length + c.length + t.length
  })
}
