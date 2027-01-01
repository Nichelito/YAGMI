// What the Today page opens with. "@" is the name. Without one, it goes together with the comma next to it.
const LINES = [
  'Hey @, let’s get after it!', 'Rise up, @. Today is yours.', '@, time to hunt.', 'Lock in, @.', 'No mercy today, @.', 'Let’s go to war, @!', 'One more day to be dangerous, @.', 'Yo @, who’s stopping you? Nobody.',
  'Chin up, chest out, @. Let’s move.', 'Stay hard, @.', 'Make them remember today, @.', '@, the arena is open.', 'Discipline first, @. Glory follows.', 'Sharpen the blade, @.', 'You were built for this, @.', 'Brick by brick, @.',
  'Hey @, make future you proud.', 'Full send today, @!', 'Win the day, @.', '@, show up and show out.', 'The work is calling, @. Pick up.', 'No zero days, @.', 'Head down, heart up, @. Go.', 'Let’s cook, @!',
  'Fear nothing, @. Do the thing.', 'Another day, another win, @.', 'Get up and get after it, @.', 'Hey champ. Yes, you, @.', 'Eyes on the prize, @.', 'Today we conquer, @.', 'Hit it with everything, @.', '@, be the storm.',
  'Warrior mode on, @.', 'Small steps, giant kills, @.', 'Keep the fire lit, @.', 'You versus you, @. Pick the winner.', 'Strong start, @. Stronger finish.', 'Let’s make some noise, @!', 'Nobody’s coming, @. Go get it.', 'Stand tall, @. Charge!',
]
const without = (line: string) => { const text = line.replace(/^@, /, '').replace(/,? @/, ''); return text[0].toUpperCase() + text.slice(1) }
let last = -1
/** One of them, never the same twice in a row. */
export function newGreeting(): (name: string) => string {
  let i = Math.floor(Math.random() * LINES.length)
  if (i === last) i = (i + 1) % LINES.length
  last = i
  return name => (name.trim() ? LINES[i].replace('@', name.trim()) : without(LINES[i]))
}
export const ALL_GREETINGS = LINES.map(l => [l.replace('@', 'Ann'), without(l)] as const)
