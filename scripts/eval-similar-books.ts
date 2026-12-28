// Lets the prompt of the Edge Function similar-books pick books for a fixed list, checks that invented books get
// no picks, and prints what a book costs. Run by .github/workflows/similar-books-eval.yml, or by hand:
//   npm install --no-save @anthropic-ai/sdk@1.20.0 && ANTHROPIC_API_KEY=... node scripts/eval-similar-books.ts [model]

import Anthropic from '@anthropic-ai/sdk'
import { SIMILAR_MODEL, parseSimilar, similarMessage } from '../supabase/functions/_shared/similarBooks.ts'

/** US dollars per million tokens: input, output. */
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-6': [4, 20],
  'claude-sonnet-5-6': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
}

/** known: whether picks are expected; 'maybe' for real but little-known books, where the picks have to be read. */
const BOOKS: { title: string; author: string; language: string; known: boolean | 'maybe' }[] = [
  { title: 'Hooky', author: 'Míriam Bonastre Tur', language: 'ger', known: 'maybe' },
  { title: 'Heartstopper', author: 'Alice Oseman', language: 'ger', known: true },
  { title: 'Persepolis', author: 'Marjane Satrapi', language: 'ger', known: true },
  { title: 'Tim in Tibet', author: 'Hergé', language: 'ger', known: true },
  { title: 'Heidi', author: 'Johanna Spyri', language: 'ger', known: true },
  { title: 'Schellen-Ursli', author: 'Selina Chönz', language: 'ger', known: true },
  { title: 'Gregs Tagebuch', author: 'Jeff Kinney', language: 'ger', known: true },
  { title: 'Der Gesang der Flusskrebse', author: 'Delia Owens', language: 'ger', known: true },
  { title: 'Ein Mann namens Ove', author: 'Fredrik Backman', language: 'ger', known: true },
  { title: 'Der Hundertjährige, der aus dem Fenster stieg und verschwand', author: 'Jonas Jonasson', language: 'ger', known: true },
  { title: 'Achtsam morden', author: 'Karsten Dusse', language: 'ger', known: true },
  { title: 'Hunkeler macht Sachen', author: 'Hansjörg Schneider', language: 'ger', known: true },
  { title: 'Der Goalie bin ig', author: 'Pedro Lenz', language: 'ger', known: 'maybe' },
  { title: 'Stiller', author: 'Max Frisch', language: 'ger', known: true },
  { title: 'Ich bin dann mal weg', author: 'Hape Kerkeling', language: 'ger', known: true },
  { title: 'Das Kind in dir muss Heimat finden', author: 'Stefanie Stahl', language: 'ger', known: true },
  { title: 'Mort', author: 'Terry Pratchett', language: 'eng', known: true },
  { title: "L'Étranger", author: 'Albert Camus', language: 'fre', known: true },
  { title: 'Il nome della rosa', author: 'Umberto Eco', language: 'ita', known: true },
  // Invented titles, by real and invented authors.
  { title: 'Der Uhrmacher von Solothurn', author: 'Martin Suter', language: 'ger', known: false },
  { title: 'Das Schweigen der Birken', author: 'Annelies Brunnhofer', language: 'ger', known: false },
  { title: 'The Lighthouse Accountant', author: 'Ian McEwan', language: 'eng', known: false },
]

const client = new Anthropic()
const model = process.argv[2] ?? SIMILAR_MODEL
const [input, output] = PRICES[model] ?? [NaN, NaN]
const costs: number[] = []
const seconds: number[] = []
let wrong = 0

async function check(book: (typeof BOOKS)[number]) {
  const start = Date.now()
  const answer = await client.messages.create(similarMessage(book, model))
  seconds.push((Date.now() - start) / 1000)
  const picks = parseSimilar(answer)
  const cost = (answer.usage.input_tokens * input + answer.usage.output_tokens * output) / 1e6
  costs.push(cost)
  const ok = picks !== undefined && (book.known === 'maybe' || (picks !== null) === book.known)
  if (!ok) wrong += 1
  // The picks as JSON, so they can be looked up in the catalogues.
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${JSON.stringify({ book, stop: answer.stop_reason, tokens: [answer.usage.input_tokens, answer.usage.output_tokens], cost: Number(cost.toFixed(5)), picks })}`)
}

console.log(`## ${model}`)
const open = [...BOOKS]
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let book = open.shift(); book; book = open.shift()) await check(book)
}))
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
console.log(`Per book: $${average(costs).toFixed(5)} on average, $${Math.max(...costs).toFixed(5)} at most; ${average(seconds).toFixed(1)} s on average, ${Math.max(...seconds).toFixed(1)} s at most`)
if (wrong) {
  console.error(`${wrong} of ${BOOKS.length} answers were wrong`)
  process.exitCode = 1
}
