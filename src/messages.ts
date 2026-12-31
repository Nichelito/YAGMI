import type { Trend } from './logic'

// Real quotes carry an author and a source, and were checked word for word against the text named there.
// Everything without an author is written for YAGMI. {, name} becomes ", Bruce", or nothing. {momentum} is the score.
type Line = string | [quote: string, author: string, source: string]

const M = 'Marcus Aurelius', S = 'Seneca', E = 'Epictetus', F = 'Benjamin Franklin', ST = 'Sun Tzu', RW = 'Ralph Waldo Emerson', TH = 'Henry David Thoreau', J = 'Samuel Johnson'
const MED = (b: string) => `Meditations, book ${b}, tr. George Long`, LET = (n: number) => `Letter ${n}, tr. Richard M. Gummere`, DIS = (b: string) => `Discourses, book ${b}, tr. George Long`
const WAR = (c: string) => `The Art of War, chapter ${c}, tr. Lionel Giles`, SR = 'Self-Reliance', WAL = (c: string) => `Walden, “${c}”`, RAS = (c: number) => `Rasselas, chapter ${c}`, WTW = 'The Way to Wealth'

export interface Rank { from: number; icon: string; name: string; color: string; lines: Record<Trend, Line[]> }
export const RANKS: Rank[] = [
  {
    from: 0, icon: '❄️', name: 'Hesitant', color: '#7fb4ff', lines: {
      up: [
        ['The journey of a thousand li commenced with a single step.', 'Lao Tzu', 'Tao Te Ching, 64, tr. James Legge'],
        ['The beginning is the most important part of any work.', 'Plato', 'The Republic, book II, tr. Benjamin Jowett'],
        ['Little strokes fell great oaks.', F, WTW],
        'First steps count double{, name}. You just took one.',
        'The ice is cracking. Keep walking.',
        'You started. Most plans never get that far.',
        'Small and done beats big and imagined{, name}.',
        'This is what the first day of a long streak looks like.',
        'From zero, every single tick shows. Enjoy that.',
        'You moved today. Tomorrow has something to build on.',
      ],
      flat: [
        ['While we are postponing, life speeds by.', S, LET(1)],
        ['Our doubts are traitors, and make us lose the good we oft might win by fearing to attempt.', 'William Shakespeare', 'Measure for Measure, act I'],
        ['Nothing will ever be attempted if all possible objections must be first overcome.', J, RAS(6)],
        ['Do what you can, with what you’ve got, where you are.', 'Squire Bill Widener, quoted by Theodore Roosevelt', 'An Autobiography, chapter 9'],
        'One tick is enough to start{, name}. Pick the easiest one.',
        'Two minutes is a fine beginning.',
        'You don’t need to feel ready. You need one small thing done.',
        'Nothing is lost here. Everything is still ahead of you{, name}.',
        'Choose one habit. Only that one, only today.',
        'The hardest part is right in front of you, and it is short.',
      ],
      down: [
        ['Therefore, my dear Lucilius, begin at once to live, and count each separate day as a separate life.', S, LET(101)],
        ['Only that day dawns to which we are awake.', TH, WAL('Conclusion')],
        ['Our lack of confidence is not the result of difficulty; the difficulty comes from our lack of confidence.', S, LET(104)],
        'Welcome back{, name}. That is all today needs: you, here.',
        'If the plan was too heavy, make it lighter. That is a good decision, not a defeat.',
        'You can restart as many times as you like. There is no limit.',
        'Commit level only. One habit. See how it feels.',
        'A rough patch is part of every long story{, name}.',
        'Make one habit so easy that you can’t say no to it.',
        'Look at your vision for a minute, then do one small thing for it.',
      ],
    },
  },
  {
    from: 10, icon: '👍', name: 'Initiator', color: '#ffb35c', lines: {
      up: [
        ['The greater part of progress is the desire to progress.', S, LET(71)],
        ['We become builders by building, and harpers by harping.', 'Aristotle', 'Nicomachean Ethics, book II, tr. F. H. Peters'],
        ['For they can conquer, who believe they can.', 'Virgil', 'The Aeneid, book V, tr. John Dryden'],
        ['Few things are impossible to diligence and skill.', J, RAS(12)],
        'It’s moving{, name}. {momentum} and climbing.',
        'You’ve shown up more than once. That’s how it begins to stick.',
        'The first days are the steepest. You’re on them, and rising.',
        'Keep it simple and repeat what worked today.',
        'You’re not trying any more. You’re doing.',
        'Every tick makes the next one a little easier{, name}.',
      ],
      flat: [
        ['First say to yourself who you wish to be, then do accordingly what you are doing.', E, DIS('III')],
        ['No longer talk at all about the kind of man that a good man ought to be, but be such.', M, MED('X')],
        ['Diligence is the mother of good luck.', F, WTW],
        'You know how to start, you’ve done it before. Same again{, name}.',
        'A pause is fine. Two ticks and you’re climbing again.',
        'Do the first one now, before you think about the rest.',
        'You’re one good day away from a green arrow.',
        'What is the one Must that would make today count?',
        'It doesn’t have to be a great day. It has to be a day with a tick in it.',
        'Hold your ground{, name}. Commit level is enough for that.',
      ],
      down: [
        ['Nothing great is produced suddenly, since not even the grape or the fig is.', E, DIS('I') + ', shortened'],
        ['We suffer more often in imagination than in reality.', S, LET(13)],
        ['Constant dropping wears away stones.', F, WTW],
        'A few missed days cost you a little, not everything. Pick it up here{, name}.',
        'Which habit slips most often? Make it smaller, or give it another moment of the day.',
        'You don’t have to catch up. You only have to continue.',
        'Today, one Must. Tomorrow, perhaps two.',
        'You’ve been higher than this, so you know the way.',
        'Ask less of yourself today, but do ask something.',
        'The arrow turns with the very next good day{, name}.',
      ],
    },
  },
  {
    from: 25, icon: '🧱', name: 'Builder', color: '#4fd1b0', lines: {
      up: [
        ['The force of character is cumulative.', RW, SR],
        ['Every habit and faculty is maintained and increased by the corresponding actions: the habit of walking by walking, the habit of running by running.', E, DIS('II')],
        ['Great works are performed not by strength, but perseverance.', J, RAS(13)],
        ['Step by step walk the thousand-mile road.', 'Miyamoto Musashi', 'A Book of Five Rings, tr. Victor Harris'],
        'Brick by brick{, name}. The wall is visible now.',
        '{momentum}. This is no longer luck, it’s a pattern.',
        'You’re building something that will carry you on the bad days.',
        'Look back two weeks. That’s your work.',
        'Good rhythm. Protect it, and don’t rush it.',
        'You kept your word to yourself today{, name}. That adds up.',
      ],
      flat: [
        ['The voyage of the best ship is a zigzag line of a hundred tacks.', RW, SR],
        ['Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts.', M, MED('V')],
        ['If you have built castles in the air, your work need not be lost; that is where they should be. Now put the foundations under them.', TH, WAL('Conclusion')],
        'A flat stretch, not a fall. Lay the next brick{, name}.',
        'Your base is solid. Use it today.',
        'Do your Musts first. The rest can wait.',
        'Even a Commit moves the arrow the right way.',
        'You’ve already done the hard part: getting here.',
        'Finish one thing before noon and see what happens.',
        'What helped you last week{, name}? Do that again.',
      ],
      down: [
        ['When thou hast been compelled by circumstances to be disturbed in a manner, quickly return to thyself.', M, MED('VI')],
        ['Be not disgusted, nor discouraged, nor dissatisfied, if thou dost not succeed in doing everything according to right principles.', M, MED('V')],
        ['Our strength grows out of our weakness.', RW, 'Compensation'],
        'A few bricks fell. The wall is still standing{, name}.',
        'You still have {momentum}. That’s a lot more than nothing.',
        'Stop the slide with one Must, at Commit level. That’s a win today.',
        'Maybe life got busy. Turn a Must into a Nice-to if it no longer fits.',
        'You built this once. Rebuilding is always faster.',
        'Three slow days say nothing about the next three.',
        'Choose the habit that makes the others easier, and do that one{, name}.',
      ],
    },
  },
  {
    from: 50, icon: '🦁', name: 'Relentless', color: '#c99bff', lines: {
      up: [
        ['Nothing great was ever achieved without enthusiasm.', RW, 'Circles'],
        ['The onset of troops is like the rush of a torrent which will even roll stones along in its course.', ST, WAR('V')],
        ['If one advances confidently in the direction of his dreams, and endeavors to live the life which he has imagined, he will meet with a success unexpected in common hours.', TH, WAL('Conclusion')],
        ['He who overcomes others is strong; he who overcomes himself is mighty.', 'Lao Tzu', 'Tao Te Ching, 33, tr. James Legge'],
        '{momentum}{, name}. People notice this kind of consistency.',
        'You’re past halfway to the fire.',
        'This is who you are now, not something you’re trying.',
        'Strong day. Leave a little energy for tomorrow.',
        'Your vision got closer today. Quietly, but it did.',
        'Keep this up and the badge will be burning{, name}.',
      ],
      flat: [
        ['Trust thyself: every heart vibrates to that iron string.', RW, SR],
        ['Always do what you are afraid to do.', RW, 'Heroism'],
        ['Now take the time… Fortune befriends the bold.', 'Virgil', 'The Aeneid, book X, tr. John Dryden, shortened'],
        ['When a man does not know what harbour he is making for, no wind is the right wind.', S, LET(71)],
        'High ground, steady pace{, name}. Hold it.',
        'You’re strong enough to have an ordinary day. Just don’t have an empty one.',
        'All your Musts today and you’re rising again.',
        'At this height, not slipping is an achievement.',
        'Which Must has become too easy? Go for the bonus.',
        'Lions rest too. Then they get up{, name}.',
      ],
      down: [
        ['That which is an obstacle on the road helps us on this road.', M, MED('V')],
        ['It is circumstances (difficulties) which show what men are.', E, DIS('I')],
        ['Never give in except to convictions of honour and good sense.', 'Winston Churchill', 'Harrow School, October 29 1941'],
        ['A quitter never wins, and a winner never quits.', 'Napoleon Hill', 'Think and Grow Rich'],
        'Still {momentum}. You have plenty to work with{, name}.',
        'Something changed these last days. Name it, then plan around it.',
        'Cut today down to your Musts, and finish them.',
        'The drop is small and the way back is short.',
        'Tired isn’t the same as finished. Go for Commit today.',
        'You don’t lose this in three days{, name}. You turn it around in one.',
      ],
    },
  },
  {
    from: 90, icon: '🔥', name: 'ON FIRE!', color: '#ff7a45', lines: {
      up: [
        ['He wins his battles by making no mistakes.', ST, WAR('IV')],
        ['The victorious strategist only seeks battle after the victory has been won.', ST, WAR('IV')],
        ['I will not steal a victory.', 'Alexander the Great', 'Plutarch, Life of Alexander, tr. Dryden and Clough'],
        ['I know of no more encouraging fact than the unquestionable ability of man to elevate his life by a conscious endeavor.', TH, WAL('Where I Lived, and What I Lived For')],
        '{momentum}. You are on fire{, name}!',
        'Remember when this looked impossible? Look at you now.',
        'You made the hard thing normal. That’s mastery.',
        'This is the version of you that your vision describes.',
        'Today was one more proof. Enjoy it{, name}, you earned it.',
        'Everything is burning in the right way. Keep feeding it.',
      ],
      flat: [
        ['The reward of a thing well done, is to have done it.', RW, 'New England Reformers'],
        ['No man is good by chance. Virtue is something which must be learned.', S, LET(123)],
        ['The good fighters of old first put themselves beyond the possibility of defeat, and then waited for an opportunity of defeating the enemy.', ST, WAR('IV')],
        'At the top, steady is the hard part{, name}. You’re doing it.',
        'A calm fire burns longest.',
        'Your Musts, one more time. That’s all it takes to stay here.',
        'Nothing to prove today. Just keep the flame alive.',
        'This level belongs to people who also show up on dull days.',
        'You could rest on this. You won’t, and that’s why you’re here{, name}.',
        'Have a look at your goals. With this momentum, maybe one is too small.',
      ],
      down: [
        ['Be like the promontory against which the waves continually break, but it stands firm.', M, MED('IV')],
        ['Just as water retains no constant shape, so in warfare there are no constant conditions.', ST, WAR('VI')],
        ['Let not future things disturb thee, for thou wilt come to them.', M, MED('VII')],
        'Still on fire{, name}. A few embers need attention.',
        'You’re at {momentum}. One full day of Musts settles this.',
        'Even champions have slow weeks. They just don’t have many in a row.',
        'Check what crowded out your Musts, and protect them tomorrow.',
        'Don’t defend the number{, name}. Do the next right thing, and it follows.',
        'Rest on purpose if you need it. Then come back at Commit.',
        'The fire is yours. Put one more log on it today.',
      ],
    },
  },
]
export const rankOf = (value: number) => [...RANKS].reverse().find(r => Math.floor(value) >= r.from)!

/** The same line all day, and another one tomorrow. */
export function lineFor(value: number, trend: Trend, day: string, name: string): { text: string; author?: string; source?: string } {
  const lines = rankOf(value).lines[trend], line = lines[Number(day.replaceAll('-', '')) % lines.length]
  if (typeof line !== 'string') return { text: line[0], author: line[1], source: line[2] }
  return { text: line.replace('{, name}', name ? `, ${name}` : '').replace('{momentum}', String(Math.floor(value))) }
}
