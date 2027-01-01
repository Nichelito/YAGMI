import { daysBetween, longDate } from './dates'
import type { Data, Entry, Note, Question, Template } from './types'

// The journal: templates that ask questions, and entries that answer them.

/** Short enough to read well as a quote. */
const LINE = 140
type Bits = Partial<Omit<Question, 'id' | 'fields'>> & { text: string; fields?: Question['fields'] }
/** One question after the other, each with a text field that has to be filled, unless it says something else. */
const ask = (...all: Bits[]): Question[] => all.map((q, i) => ({ id: `q${i + 1}`, hint: '', more: '', fields: [text(`q${i + 1}a`, true)], ...q }))
const text = (id: string, required = false, more: Partial<Question['fields'][number]> = {}): Question['fields'][number] => ({ id, kind: 'text', label: '', required, min: 1, max: 10, limit: null, ...more })
const number = (id: string, required: boolean, min: number, max: number, label = ''): Question['fields'][number] => ({ id, kind: 'number', label, required, min, max, limit: null })
const three = (word: string, limit: number) => [1, 2, 3].map(n => text(`${word}${n}`, n === 1, { limit }))
const make = (id: string, name: string, icon: string, color: string, rest: Partial<Template> & { questions: Question[] }): Template => ({ id, name, icon, color, subtitle: '', description: '', order: 0, hidden: false, createdAt: 0, updatedAt: 0, deleted: false, ...rest })

export const SCORE = 'day-score', WINS = 'wins', GRATITUDE = 'gratitude', ANALOG = 'analog'
/** The app itself relies on these: their questions stay as they are, and they can be hidden but not deleted. */
export const FIXED = [SCORE, WINS, GRATITUDE, ANALOG]
/** The three that belong to every evening, in the order they are offered. */
export const EVENING = [SCORE, WINS, GRATITUDE]

// The words of Wins, 3-FR, Dream, Free, SCAN and SCIS are Nichelito's. They are kept word for word.
export const BUILT_IN: Template[] = [
  make(SCORE, 'Day Score', '📆', '#c2500a', {
    description: 'One number for the day, and a few words if you like. Over time it shows you how you are really doing.',
    questions: ask({
      text: 'On a scale of 1 to 5, how would you score your day?',
      hint: 'In a few words, even a small sentence, say what is behind your score: how you felt, something you achieved, someone who made it better, anything you are grateful for. Your future self will be glad to find it here.',
      fields: [number('score', true, 1, 5), text('why')],
    }),
  }),
  make(WINS, 'Wins', '🏆', '#0f8060', {
    description: '_Acknowledge your wins, and genuinely take a second to pat yourself on the back. Doing so activates important circuitry in the brain that makes you stronger, with higher levels of self-esteem, and actually bolsters your stress tolerance._',
    questions: ask({
      text: 'Write down your biggest win(s).',
      hint: 'Look for two types: **Progress** (something you did well, or did "less bad" than before) and **Insights** (a lesson or realization you gained, especially from a rough moment). Be specific/use numbers where you can (e.g. "walked 30 min instead of smoking" beats "did better"). If the day/week was bad, dig for the insight-win anyway — that\'s often the most valuable kind.\n\nYour wins come back later as a quote at the top of your journal. So write each one as a full sentence, starting for example with **“I am so proud of myself today because I…”**',
      fields: three('win', LINE),
    }),
  }),
  make(GRATITUDE, 'Gratitude', '🙏', '#c8307f', {
    description: 'Think back over your day. What was good in it, even for a moment? The simplest things count the most: a warm meal, a message from a friend, a body that carried you.',
    questions: ask({
      text: 'What are you grateful for today?',
      hint: 'Say what it is, and why it matters to you.\n\nYour words come back later as a quote at the top of your journal. So write each one as a full sentence, starting for example with **“I am so happy and grateful that…”**',
      fields: three('thanks', LINE),
    }),
  }),
  make(ANALOG, 'Analog', '✍️', '#6b7391', {
    description: 'For the days you wrote on paper. This only keeps track that you did.',
    questions: ask({
      text: 'Where is it, and what is it about?',
      hint: 'Note whatever you want: the notebook it is in, the page, or a short summary. You can also leave this empty and just press Complete.',
      fields: [text('q1a')],
    }),
  }),
  make('free', 'Free', '🦅', '#0b7b9c', {
    subtitle: 'Freestyle',
    questions: ask({ text: 'Write whatever you want in the format you want.', hint: 'Ideally formulate questions that you answer.' }),
  }),
  make('dream', 'Dream', '💭', '#7a3fe0', {
    subtitle: 'Dream recall',
    questions: ask({ text: 'Write the dream(s) you had tonight with as much details as you can possibly recall.' }),
  }),
  make('3-fr', '3-FR', '🗿', '#6b7391', {
    subtitle: '3-Fold Review',
    description: 'At day\'s end, in a quiet space, replay your day like a movie — **in reverse**, from evening back to morning. Then move through three passes. Jot brief reflections after each stage. Consistency matters more than depth at first — the self-awareness compounds over time.',
    questions: ask(
      { text: 'Objective Review', hint: 'What happened? Just the sequence of events, people, places. No judgment, no emotion — pure observation.' },
      { text: 'Moral/Ethical Review', hint: 'Did my actions align with my values? Where did I fall short? Note it without self-criticism — awareness, not judgment.' },
      { text: 'Inner Review', hint: 'What did I feel, and why? What triggered strong emotions, and what beliefs were underneath them? Any recurring patterns?' },
    ),
  }),
  make('scan', 'SCAN', '👁️', '#2f5bea', {
    description: 'Connect intellectually & emotionally to your Apex Vision.',
    questions: ask(
      { text: 'Is there anything that happened, is happening, or could/will happen that I want to journal about?', hint: 'List what surfaces, then pick the one with the most emotional charge.', fields: [text('q1a')] },
      { text: 'Entry type', hint: '_Past = Retroactive, Present = Responsive, Future = Preemptive._' },
      { text: 'Topic', hint: '_The one thing here I most need to address._' },
      { text: 'What do I want?', hint: '_One line — the deeper want underneath the surface craving._', more: '**What do I want** — breathe, place your attention on your chest, find the part of you that\'s hurting/wanting, and ask what it\'s really after. Go past the surface craving to the deeper desire underneath.' },
      { text: 'How can I win?', hint: '_One move, internal or external, that gets you closer to that feeling._', more: '**How can I win** — admit you don\'t yet know the answer, imagine how you want to feel once this is resolved, then brainstorm a list of options — mix external actions (do a task, take a walk, make a plan) with internal ones (reframe, self-compassion, remember your dignity) — and pick the one (or combo) that best moves you toward that feeling.' },
      { text: 'Who will I be?', hint: '_Name the version of you who\'d handle this well._', more: '**Who will I be** — "put on his hat": write a line or two in his voice, his attitude, how he sees this.' },
      { text: 'Resonance', hint: '_1–10 — how aligned/settled do you feel now?_\n\nWhen you finish **Lock-In with the feeling you get when you imagine yourself showing up the way you want today.**', more: '**Resonance** — below 7–8, keep writing until it lands.', fields: [number('q7n', true, 1, 10)] },
    ),
  }),
  make('scis', 'SCIS', '🕯️', '#c2500a', {
    subtitle: 'Sunday Check-In System',
    description: '**Before you begin**\n\nDid you run the program or get run by noise?\n\nThere is no such thing as "missing a day"… there is only falling out of integrity and betraying your future self by breaking promises made.\n\n**Tier 1 ≈ 25–30 min. Tier 2 (🔍 Go deeper) is optional, +20–30 min — fold it open only when you have the time and the appetite.**',
    questions: ask(
      {
        text: '🏆 WINS\nWhat made you instantly respect yourself more this week?', hint: 'You saw yourself in motion and didn\'t flinch or downplay it. Because deep down, you always knew you were meant to operate like this. What was it?',
        more: '- With all the fluff of the week out of the way, what did you actually get done? What did you accomplish? Where did you make significant progress? Acknowledge your wins, and genuinely take a second to pat yourself on the back.\n- What aligned action did your future self watch you take, and nod silently in approval of?\n- Of everything above — what\'s the win that deserves real celebration, and what is it anchoring in for who you\'re becoming?',
      },
      {
        text: '⚠️ SLIP\nWhere did you lower your standards in private and hope it wouldn\'t count?', hint: 'There were no witnesses. So you thought it didn\'t register. It did. Call it out.',
        more: '- We all make mistakes. What mistakes or blunders did you make this week — and what\'s the lesson, so you correct your behaviour moving forward?\n- Be honest: where did you decide to take your foot off the gas and give less effort than you\'re capable of?\n- Where did you say you\'d do something — and quietly opt out?\n- When did you know you were out of alignment, but kept going anyway? What story kept you from stopping?\n- What excuses did you hide behind that you heard yourself say, and knew was fake?\n- What action did you delay while calling it strategy? Where did you rebrand fear as patience and convince yourself you were being wise?\n- What goal did you keep vague, so you wouldn\'t have to feel like you failed? What clarity must you restore?\n- What did you pretend "wasn\'t the right time for"? Keep it real — time was not the issue. Courage was.\n- What feedback have you received before, refused to integrate, and now see the cost of inaction?\n- What action did you avoid because you knew it would cost you comfort? Where did you vote for comfort instead of evolution?',
      },
      {
        text: '⚡ ENERGY\nWhat bled your energy this week, and why did you allow it?', hint: 'Track the leak and kill the tolerance. Identify the permissions you gave to mediocrity. Be precise.',
        more: '- This week, you felt most powerful when… track the conditions — environment, action, outcome. Recreate them. Make power predictable.\n- Where did you protect your energy like a high-value asset? Every "no" was a "yes" to power. What did you refuse to tolerate, and how did that pay off?\n- What did you postpone or neglect that caused a slow drain all week? How will you avoid it next time?\n- What decision killed your excuses and restored your energy the moment you made it?\n- What environments, rituals, or decisions amplified your energy — how do you build more of that next week?',
      },
      {
        text: '🔪 KILL\nWhat did you release and eliminate this week — belief, habit, or distraction?', hint: 'What formerly felt "part of you" that you now recognise as an impostor? Name the virus you deleted. Without nostalgia.',
        more: '- You proved who you\'re becoming by what you chose. You exposed who you still protect by what you didn\'t. What did you keep in your life that contradicts who you\'re becoming — and what will you do about it?\n- What moment did you act from your upgraded identity rather than old conditioning? Make this new behaviour the new default, the standard, rather than the exception — state it explicitly.\n- What did you clean up this week that your old self would have previously ignored?\n- Your habits are not neutral — they\'re either programming your ideal future or sabotaging it. What habits showed up that need breaking? Did you interrupt them, or submit to autopilot?\n- What behaviour have you labelled "still working on" when you were just afraid to kill it? Where were you waiting for permission to cut what should already be dead?\n- Now that you\'ve named it — beat your old self to the punch. What\'s your game plan against it for the week to come?',
      },
      {
        text: '🔥 EDGE\nWhat intelligent move are you holding back on, because you know it would change everything?', hint: 'Name the execution you\'ve rehearsed but haven\'t fired because it means no going back.',
        more: '- What part of you are you still protecting that needs to be exterminated? That trait was built in a crisis. Now it\'s anchoring you to mediocrity. Identify it so you can kill it once and for all.\n- Where is the discomfort that actually means you\'re evolving? What decision felt unnatural only because it broke your past pattern of playing small?\n- This is the pressure point where your next level demands evidence. One identity ends when the action begins — choose who executes, without feigning confusion.',
      },
      {
        text: '🪬 RUBI\nIf Rubi shadowed you this past week, what\'s the one thing he\'d say — "Fix this. Now!"?', hint: 'You already know. Say it first.',
        more: '- What kind of support would be the most helpful right now? Say what you need, not what makes you look composed.\n- Where do you need the hard thing said, the one you\'re pretending not to hear? Which lie are you hoping stays undetected a little longer?\n- Where do you want intense accountability? Name the commitment that terrifies you enough to need a witness.',
      },
      {
        text: '✨ SHIFT\nOne sentence from your ideal future self to now. Advice for next week.', hint: 'Channel the signal from the self that already won. What instruction does he have to help you bring him into being, sooner?',
        more: '- Set the alignment for next week, now — the behaviours you highlight here will return as autopilot. What would your ideal future self refuse to tolerate another week of, and how are you eradicating it by next Sunday?\n- What non-negotiable action step makes it impossible to pretend you\'re the old self?',
      },
    ),
  }),
].map((t, order) => ({ ...t, order }))

/** The templates as they are now: what comes with the app, with what was changed, then one's own. */
export function templatesFrom(stored: Template[]): Template[] {
  const changed = new Map(stored.map(t => [t.id, t]))
  const own = stored.filter(t => !t.deleted && !BUILT_IN.some(b => b.id === t.id)).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
  return [...BUILT_IN.flatMap(b => { const t = changed.get(b.id); return !t ? [b] : FIXED.includes(b.id) ? [{ ...b, icon: t.icon, color: t.color, hidden: t.hidden, updatedAt: t.updatedAt }] : t.deleted ? [] : [t] }), ...own]
}

export const entryId = (templateId: string, day: string) => `${templateId}:${day}`
/** A new entry keeps its own copy of the questions, so that changing the template later doesn't touch it. */
export const draftOf = (t: Template, day: string, now: number): Entry => ({ id: entryId(t.id, day), templateId: t.id, day, createdAt: now, name: t.name, icon: t.icon, color: t.color, questions: t.questions, answers: {}, done: false, archived: false, trashed: null, updatedAt: now, deleted: false })
/** The entry of a kind for a day. */
export const entryFor = (data: Pick<Data, 'entries'>, templateId: string, day: string) => data.entries.find(e => e.templateId === templateId && e.day === day)
/** A copy of a template to start from: everything but its title and its icon. */
export const copyOf = (t: Template, id: string, now: number): Template => ({ ...t, id, name: '', icon: NEW_ICON, hidden: false, deleted: false, createdAt: now, updatedAt: 0 })
export const NEW_ICON = '📓'
/** Types in the order they were put in. New ones come last. */
export const arranged = (templates: Template[], order: string[]) => { const at = new Map(order.map((id, i) => [id, i])); return [...templates].sort((a, b) => (at.get(a.id) ?? 1e6) - (at.get(b.id) ?? 1e6)) }
const given = (v: unknown) => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' && !!v.trim())
export const isBlank = (e: Entry) => !Object.values(e.answers).some(given)
/** The mandatory fields that are still empty. */
export const openFields = (q: Question, e: Entry) => q.fields.filter(f => f.required && !given(e.answers[f.id]))
export const canComplete = (e: Entry) => e.questions.every(q => !openFields(q, e).length)
/** Completed, and still complete if it was changed since. */
export const isComplete = (e: Entry) => e.done && canComplete(e)
const words = (e: Entry) => e.questions.flatMap(q => q.fields.filter(f => f.kind === 'text').map(f => e.answers[f.id])).filter((v): v is string => typeof v === 'string' && !!v.trim()).map(v => v.trim())
export const excerpt = (e: Entry) => words(e)[0]?.replace(/\s+/g, ' ') ?? ''
export const searchable = (e: Entry) => [e.name, ...e.questions.map(q => q.text), ...words(e), longDate(e.day), e.day].join(' ').toLowerCase()

// ---- Day Score ----

const SETS = [['☹️', '😐', '🙂', '😁', '🥳'], ['🧊', '🥶', '😐', '😊', '🔥'], ['🪨', '🪵', '🧱', '🪙', '💎'], ['🐌', '🚶', '🚴', '🏃', '🚀'], ['🩶', '🤍', '💛', '🧡', '❤️'], ['🌧️', '🌦️', '☁️', '🌤️', '☀️'], ['🥀', '🌱', '🌿', '🌷', '🌹']]
/** Every day has its set of five, from the lowest to the highest score. */
export const scoreEmojis = (day: string) => SETS[((daysBetween('2026-01-01', day) % SETS.length) + SETS.length) % SETS.length]
export const scoreOf = (e: Entry | undefined): number | null => (e && typeof e.answers.score === 'number' ? e.answers.score : null)
export const scores = (data: Data): Map<string, number> => new Map(data.entries.flatMap(e => { const s = e.templateId === SCORE ? scoreOf(e) : null; return s === null ? [] : [[e.day, s] as const] }))
/** A smooth line through the scores: every point is the average of the days around it, the nearest counting most. */
export function smooth(points: { at: number; value: number }[], from: number, to: number, reach = 5): { at: number; value: number }[] {
  if (points.length < 2) return []
  const first = Math.max(from, points[0].at), last = Math.min(to, points.at(-1)!.at)
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const at = first + i
    let sum = 0, weight = 0
    for (const p of points) { const w = Math.exp(-(((p.at - at) / reach) ** 2) / 2); sum += w * p.value; weight += w }
    return { at, value: sum / weight }
  })
}

// ---- What comes back ----

export interface Quote { text: string; day: string }
/** A number between 0 and 1 that is always the same for the same seed. */
export const chance = (seed: number) => { let t = (seed + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** One sentence from earlier Wins and one from earlier Gratitude. Only complete entries count, and empty fields don't. */
export const quotes = (data: Data, today: string, seed: number): Quote[] => [WINS, GRATITUDE].flatMap((id, i) => {
  const all = data.entries.filter(e => e.templateId === id && e.day < today && isComplete(e)).flatMap(e => words(e).map(text => ({ text: text.replace(/\s+/g, ' ').replace(/^["“]|["”]$/g, ''), day: e.day })))
  return all.length ? [all[Math.floor(chance(seed + i * 7919) * all.length)]] : []
})

// ---- Files to keep ----

/** A name any computer takes for a file. */
const forFile = (name: string) => [...name].filter(c => c >= ' ' && !'\\/:*?"<>|#^[]'.includes(c)).join('').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80).trim()
const entryFile = (e: Entry) => `${e.day.replaceAll('-', '')}-${forFile(e.name).split(' ').map(w => w[0].toUpperCase() + w.slice(1)).join('') || 'Entry'}`
function entryText(e: Entry): string {
  const parts = e.questions.map(q => {
    const answers = q.fields.map(f => { const v = e.answers[f.id]; return given(v) ? `${f.label ? `**${f.label}** ` : ''}${f.kind === 'number' ? `${v} / ${f.max}` : String(v).trim()}` : '' }).filter(Boolean)
    return [`## ${q.text.replace(/\n/g, ': ')}`, q.hint && q.hint.split('\n').map(l => `> ${l}`.trim()).join('\n'), answers.join('\n\n') || '–'].filter(Boolean).join('\n\n')
  })
  return `# ${e.icon} ${e.name}\n\n${longDate(e.day)}${isComplete(e) ? '' : ' (incomplete)'}\n\n${parts.join('\n\n')}\n`
}
/** Every name once: the second one of a kind gets a number. */
function unique(files: [name: string, text: string][]): Record<string, string> {
  const out: Record<string, string> = {}, taken = new Set<string>()
  for (const [name, text] of files) {
    let k = name
    for (let n = 2; taken.has(k.toLowerCase()); n++) k = `${name} ${n}`
    taken.add(k.toLowerCase())
    out[`${k}.md`] = text
  }
  return out
}
/** Like the notes, without the trash, and with archived ones in a folder of their own. */
export const journalFiles = (entries: Entry[]) => unique(entries.filter(e => e.trashed === null).sort((a, b) => a.createdAt - b.createdAt).map(e => [`${e.archived ? 'Archive/' : ''}${entryFile(e)}`, entryText(e)]))
/** Notes by their title. Archived ones are in a folder of their own, and the trash isn't written out. */
export const noteFiles = (notes: { note: Note; archived: boolean; on: string }[]) => unique([...notes].sort((a, b) => a.note.createdAt - b.note.createdAt).map(({ note, archived, on }) => {
  const [title, ...rest] = note.text.split('\n')
  return [`${archived ? 'Archive/' : ''}${forFile(title) || 'Untitled'}`, `# ${title.trim() || 'Untitled'}\n\n${on ? `_${on}_\n\n` : ''}${rest.join('\n').trim()}\n`]
}))
