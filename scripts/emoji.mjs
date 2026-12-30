// Builds the emoji search lists in src/emoji from emojibase-data. Run: node scripts/emoji.mjs
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const load = createRequire(import.meta.url)
const NEWEST = 15 // newer emojis still show as empty boxes on many systems
const codes = load('emojibase-data/en/shortcodes/emojibase.json')
for (const lang of ['en', 'fr', 'es', 'de', 'it', 'pt']) {
  const rows = load(`emojibase-data/${lang}/data.json`)
    .filter(e => e.group !== undefined && e.group !== 2 && e.version <= NEWEST)
    .sort((a, b) => a.order - b.order)
    .map(e => [e.emoji, e.group, e.label, [...(e.tags ?? []), ...(lang === 'en' ? [codes[e.hexcode] ?? []].flat().map(c => c.replaceAll('_', ' ')) : [])].join('|')])
  writeFileSync(new URL(`../src/emoji/${lang}.json`, import.meta.url), JSON.stringify(rows))
  console.log(lang, rows.length)
}
