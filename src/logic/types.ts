export interface Synced { id: string; updatedAt: number; deleted: boolean }
export interface Area extends Synced { name: string; icon: string; order: number }

/** How something looks. Linked items take colour and area from what they are linked to, unless `override` is on. The emoji is always their own. */
export interface Look { icon: string; color: string; areaId: string | null }
/** At most one of the two is set. */
export interface Link { visionId: string | null; goalId: string | null; override: boolean }

export interface Vision extends Synced, Look {
  name: string
  text: string
  image: string | null
  order: number
  createdDay: string
  doneDay: string | null
}
/** Pictures live apart from the rest, so that they are only read when shown. */
export interface Image extends Synced { data: string }
/** The one record about the user: name and life statement. */
export interface Profile extends Synced { name: string; statement: string; text: string; icon: string; color: string; image: string | null }

/**
 * How often a habit is meant to happen.
 * - day: every chosen weekday (0 = Sunday).
 * - week, month: `times` within the period. `days` or `dates` say when it shows up. A week starts on `anchor`.
 * - every: n days after it was last done.
 */
export type Every =
  | { kind: 'day'; days: number[] }
  | { kind: 'week'; days: number[]; times: number; anchor: number }
  | { kind: 'month'; days: number[] | null; dates: number[] | null; times: number }
  | { kind: 'every'; n: number }
/** What a habit counts: for each time, or added up over its week or month ('total'). */
export interface Measure { unit: string; target: number; levels: { min: number; bonus: number } | null; per: 'time' | 'total' }
/** The rules of a habit from a day on. Changing a habit adds a rule, so that the past keeps its own. */
export interface Rule { from: string; must: boolean; every: Every; measure: Measure | null }
export type Moment = 'any' | 'morning' | 'day' | 'evening' | 'night'
/** Days during which a habit counted towards a goal, both included. */
export interface Feed { goalId: string; from: string; to: string | null }
export interface Habit extends Synced, Look, Link {
  name: string
  order: number
  moment: Moment
  createdDay: string
  /** Day it was deleted. What it did before stays part of the history. */
  endDay: string | null
  rules: Rule[]
  feeds: Feed[]
}
/** 0 = entered, but not enough. 1 = commit, 2 = target (or simply done), 3 = bonus. */
export type Level = 0 | 1 | 2 | 3
export interface Checkin extends Synced { habitId: string; day: string; level: Level; amount: number | null }

export type Priority = 0 | 1 | 2 | 3
/** A project is a task that holds other tasks. For a project, `day` is its deadline. */
export interface Task extends Synced, Look, Link {
  title: string
  createdAt: number
  priority: Priority
  /** Planned day, or null while it waits in the inbox. */
  day: string | null
  /** 'week' means some time in the week around `day`. */
  span: 'day' | 'week'
  /** Minutes after midnight, or null for no set time. */
  start: number | null
  minutes: number
  doneDay: string | null
  isProject: boolean
  /** A list that is never finished, such as a shopping list. */
  persistent: boolean
  projectId: string | null
  /** The day this was chosen as the one thing to do. It is shown on that day only, never as part of the task. */
  frog: string | null
  /** Days it was planned for and left open. */
  missed: { from: string; to: string }[]
  /** What it is waiting for. While it does, it rests: it doesn't count for a day. */
  pending: Pending | null
  /** Days it was pending before, both included. */
  waited: Waited[]
}
/** In words, or something that has to be finished first. `remind` is a day to think of it again. */
export interface Pending { since: string; text: string; link: NoteLink | null; remind: string | null }
/** `was` is only kept when it opened by itself, so that it can go back to waiting if that was a mistake. */
export interface Waited { from: string; to: string; was: Pending | null }
/** A time off, both days included. Without an end it still goes on. */
export interface Holiday extends Synced { from: string; to: string | null }
/** A target that was reached before the goal went further. */
export interface Stage { from: number; start: string; target: number; due: string; value: number; day: string }
/** `from`, `createdDay`, `target` and `due` describe the current stage. */
export interface Goal extends Synced, Look {
  name: string
  visionId: string | null
  override: boolean
  unit: string
  from: number
  target: number
  createdDay: string
  due: string
  doneDay: string | null
  /** Where it stood when it was completed. */
  doneValue: number | null
  stages: Stage[]
}
/** Where a goal stood on a day, by hand. `fed` is what its habits had added up to at that moment. */
export interface GoalLog extends Synced { goalId: string; day: string; value: number; fed: number }

/** What a note belongs to. Projects are tasks. */
export interface NoteLink { table: 'visions' | 'goals' | 'habits' | 'tasks'; id: string }
/** Every note is its own record, whether it belongs to something or stands alone. The first line is its title. */
export interface Note extends Synced { text: string; pinned: boolean; createdAt: number; editedAt: number; link: NoteLink | null
  /** Put away or not, by hand. Null follows what it belongs to: closed things take their notes along. */
  archived: boolean | null
  /** When it was thrown away. It is gone for good after 30 days. */
  trashed: number | null
}

/** Something to fill in: free text, or a number from `min` to `max`. `limit` is the most characters. */
export interface Field { id: string; kind: 'text' | 'number'; label: string; required: boolean; min: number; max: number; limit: number | null }
/** `hint` says how to approach it, and `more` is folded away until it is wanted. Both know **bold**, _italic_ and lists. */
export interface Question { id: string; text: string; hint: string; more: string; fields: Field[] }
/** What a kind of journal entry asks. The ones that come with the app can be hidden, never deleted. */
export interface Template extends Synced { name: string; subtitle: string; description: string; icon: string; color: string; order: number; hidden: boolean; createdAt: number; questions: Question[] }
/** One entry. There is one of each kind for a day, not counting the trash, and `day` is the day it is about. */
export interface Entry extends Synced { templateId: string; day: string; createdAt: number; name: string; icon: string; color: string; questions: Question[]; answers: Record<string, string | number>; done: boolean
  /** Put away by hand. It still counts everywhere. */
  archived: boolean
  /** When it was thrown away. Then it counts nowhere, and is gone for good after 30 days. */
  trashed: number | null
}

// ---- Timers ----

/** A step of a routine. Without `seconds` it lasts until Continue is pressed. `sound` plays when it starts: '' is the standard one. */
export interface Step { id: string; kind: 'step'; name: string; icon: string; color: string; seconds: number | null
  /** Stop at its end, until Continue is pressed. */
  wait: boolean
  sound: string
  links: NoteLink[]
  /** The working part of a Pomodoro. Finished ones are counted. */
  focus: boolean
}
/** Everything in it is done several times, with a rest of some seconds in between. It can hold one more of its kind. */
export interface Repeat { id: string; kind: 'repeat'; times: number; rest: number; items: Part[] }
export type Part = Step | Repeat
/** `sound` is for the end. */
export interface Routine extends Synced { name: string; description: string; icon: string; color: string; order: number; hidden: boolean; groupId: string | null; createdAt: number; sound: string; links: NoteLink[]; items: Part[] }
export interface Group extends Synced { name: string; icon: string; order: number }

export type ClockKind = 'stopwatch' | 'timer' | 'routine'
/**
 * The one clock of the app, with the id 'now'. Everything about it follows from the time of day, so it stays right when
 * the app is closed. Times are in milliseconds.
 */
export interface Clock extends Synced {
  kind: ClockKind
  /** When it was first started. */
  started: number
  /** How long this step, or all of it without a routine, had run when it was last set going. */
  ran: number
  /** When it was last set going. Null while it stands still. */
  since: number | null
  /** How long a timer takes. */
  length: number
  /** Where a stopwatch stood at every lap. */
  laps: number[]
  links: NoteLink[]
  /** Its own copy, so that changing the routine doesn't disturb it. */
  routine: Pick<Routine, 'id' | 'name' | 'icon' | 'color' | 'sound' | 'items'> | null
  /** Which step it is at, counting repeated ones. */
  at: number
  /** The step is over, and Continue has to be pressed. */
  waits: boolean
  /** Time spent in each step of the routine, by its id. */
  spent: Record<string, number>
  /** Pomodoro rounds that were finished. */
  rounds: number
  /** When it came to its end. Then it only waits for an answer. */
  ended: number | null
}

/** What time was spent on. `amount` is what it added to a habit or a goal, or null if it added nothing. */
export interface LogLink extends NoteLink { seconds: number; amount: number | null; name: string; icon: string }
export interface TimeLog extends Synced {
  kind: ClockKind | 'hand'
  /** The name of the routine, if it was one. */
  name: string
  icon: string
  routineId: string | null
  day: string
  /** Minutes after midnight. */
  start: number | null
  seconds: number
  rounds: number
  laps: number[]
  links: LogLink[]
  createdAt: number
}
/** A sound of one's own. Like pictures, they live apart from the rest. */
export interface Sound extends Synced { name: string; data: string }

export interface Data {
  holidays: Holiday[]
  /** Null while nothing runs. */
  clock: Clock | null
  /** All of them, hidden ones too. */
  routines: Routine[]
  groups: Group[]
  /** The latest first. */
  timeLogs: TimeLog[]
  notes: Note[]
  /** All of them, hidden ones too. */
  templates: Template[]
  /** The latest day first. Without the trash. */
  entries: Entry[]
  entryTrash: Entry[]
  areas: Area[]
  visions: Vision[]
  goals: Goal[]
  goalLogs: GoalLog[]
  habits: Habit[]
  /** Deleted habits, for the history. */
  pastHabits: Habit[]
  checkins: Checkin[]
  tasks: Task[]
  profile: Profile | null
}
export const TABLES = ['areas', 'habits', 'checkins', 'tasks', 'goals', 'goalLogs', 'visions', 'images', 'profile', 'notes', 'templates', 'entries', 'holidays', 'clock', 'routines', 'groups', 'timeLogs', 'sounds'] as const
export type TableName = (typeof TABLES)[number]

export const GREY = '#6b7391'
export const COLORS = ['#2f5bea', '#0b7b9c', '#c2500a', '#c8307f', '#7a3fe0', '#0f8060']
// Fixed ids and the oldest possible edit time: two devices agree on them, and any edit wins.
export const DEFAULT_AREAS: Area[] = [
  ['health', 'Health', '🧬'], ['work', 'Work & Craft', '⚒️'], ['relationship', 'Relationship', '🔗'], ['learning', 'Learning', '🧠'], ['spirituality', 'Spirituality', '👁️'], ['fun', 'Fun', '🎉'],
]
  .map(([id, name, icon], order) => ({ id, name, icon, order, updatedAt: 0, deleted: false }))
