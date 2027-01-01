import { useState } from 'react'

// What the empty name fields suggest. Every kind is shuffled, and nothing comes back before all were shown.
const ALL = {
  habits: ['Workout', 'Read 20 pages', 'Cold shower', 'Meditate', 'Walk 10,000 steps', 'Write for 30 minutes', 'Stretch', 'In bed by 10', 'Cook at home', 'Practise guitar', 'No phone before 9', 'Call someone I love', 'Learn 10 Spanish words', 'Deep work', 'Drink 2 litres of water', 'Make the bed'],
  tasks: ['Book the dentist', 'Renew my passport', 'Call the landlord', 'Send the invoice', 'Fix the bike', 'Buy a birthday gift', 'Reply to Sarah', 'Clean the fridge', 'Cancel that subscription', 'Back up my photos', 'Sign the contract', 'Water the plants', 'Return the parcel', 'Write the first draft', 'Ask for a raise', 'Change the light bulb'],
  projects: ['Create a website', 'Plan a trip to Japan', 'Paint the living room', 'Launch my podcast', 'Build a bookshelf', 'Move to a new flat', 'Organise a surprise party', 'Write a short film', 'Start a vegetable garden', 'Record a demo', 'Redo my résumé', 'Sell the old car', 'Learn to sail', 'Set up a home gym', 'Make a photo book', 'Prepare my talk'],
  lists: ['Shopping list', 'Books to read', 'Films to watch', 'Gift ideas', 'Places to visit', 'Recipes to try', 'Questions for my doctor', 'Things to repair', 'Restaurants to try', 'Ideas for videos', 'Things to sell', 'Songs to learn', 'Packing list', 'Wish list', 'Business ideas', 'Words to look up'],
  visions: ['A house by the sea', 'Run my own company', 'Speak five languages', 'Strong and agile at 80', 'A family that laughs a lot', 'Publish a novel', 'Live off my music', 'Sail around the world', 'Financially free', 'A black belt', 'My own restaurant', 'Act on a big stage', 'A farm with horses', 'Teach what I love', 'A calm and clear mind', 'Coach a winning team'],
  areas: ['Family', 'Money', 'Home', 'Creativity', 'Friends', 'Adventure', 'Career', 'Music', 'Community', 'Love', 'Nature', 'Travel', 'Sport', 'Studies', 'Rest', 'Parenting'],
  goals: [
    ['Grow my newsletter', 1000, 'readers'], ['Run a marathon', 42, 'km'], ['Write my first book', 300, 'pages'], ['Save for a house', 50000, 'dollars'], ['Read more books', 24, 'books'], ['Do a strict pull-up set', 20, 'pull-ups'], ['Build a portfolio', 12, 'pieces'], ['Learn Italian', 2000, 'words'],
    ['Meditate for 100 hours', 100, 'hours'], ['Find my first clients', 10, 'clients'], ['Cook from every continent', 50, 'recipes'], ['Cycle across the country', 1200, 'km'], ['Record an album', 10, 'songs'], ['Plant a small forest', 200, 'trees'], ['Lift my own weight', 80, 'kg'], ['Give more talks', 6, 'talks'],
  ] as [string, number, string][],
}
type Kind = keyof typeof ALL
const decks: Partial<Record<Kind, unknown[]>> = {}
function draw<K extends Kind>(kind: K): (typeof ALL)[K][number] {
  const deck = (decks[kind] ??= [])
  if (!deck.length) for (const x of ALL[kind]) deck.splice(Math.floor(Math.random() * (deck.length + 1)), 0, x)
  return deck.pop() as (typeof ALL)[K][number]
}
/** An example that stays the same while the form is open. */
export const useExample = <K extends Kind>(kind: K): (typeof ALL)[K][number] => {
  const [mine, setMine] = useState(() => ({ kind, text: draw(kind) }))
  if (mine.kind === kind) return mine.text
  const next = { kind, text: draw(kind) }
  setMine(next)
  return next.text
}
