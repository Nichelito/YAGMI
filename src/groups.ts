import { lookOf, type Data, type Habit, type Moment } from './logic'
import type { Grouping } from './prefs'

export const MOMENTS: readonly (readonly [Moment, string, string])[] = [['morning', '🌅', 'Morning'], ['day', '☀️', 'Day'], ['evening', '🌇', 'Evening'], ['night', '🌙', 'Night'], ['any', '', 'Any time']]
export interface Group { id: string; icon: string; name: string; habits: Habit[] }
/** The groups habits are shown in, in the order chosen on the Habits page. Today follows the same one. */
export function groupHabits(data: Data, habits: Habit[], by: Grouping): Group[] {
  if (by === 'manual') return [{ id: 'all', icon: '', name: '', habits }]
  if (by === 'moment') return MOMENTS.map(([id, icon, name]) => ({ id, icon, name, habits: habits.filter(h => h.moment === id) }))
  return [...data.areas, { id: '', icon: '', name: 'No area' }].map(a => ({ id: a.id, icon: a.icon, name: a.name, habits: habits.filter(h => (lookOf(data, h).areaId ?? '') === a.id) }))
}
