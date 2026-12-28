// Writes texts for a fixed list of books with the prompt of the Edge Function book-text, checks that invented
// books get none, and prints what a book costs. Run by .github/workflows/book-texts-eval.yml, or by hand:
//   npm install --no-save @anthropic-ai/sdk@1.20.0 && ANTHROPIC_API_KEY=... node scripts/eval-book-texts.ts [model ...]

import Anthropic from '@anthropic-ai/sdk'
import { TEXT_MODEL, parseText, textMessage } from '../supabase/functions/_shared/bookText.ts'

/** US dollars per million tokens: input, output. */
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-6': [4, 20],
  'claude-sonnet-5-6': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
}

/** known: whether a text is expected; 'maybe' for real but little-known books, where the text has to be read. */
const BOOKS: { title: string; author: string; language: string; known: boolean | 'maybe' }[] = [
  { title: 'Tschick', author: 'Wolfgang Herrndorf', language: 'ger', known: true },
  { title: 'Der Richter und sein Henker', author: 'Friedrich Dürrenmatt', language: 'ger', known: true },
  { title: 'Die Schweiz, das Gold und die Toten', author: 'Jean Ziegler', language: 'ger', known: true },
  { title: 'Milchgeld', author: 'Volker Klüpfel', language: 'ger', known: true },
  { title: 'Mort', author: 'Terry Pratchett', language: 'eng', known: true },
  { title: "L'Étranger", author: 'Albert Camus', language: 'fre', known: true },
  { title: 'Il nome della rosa', author: 'Umberto Eco', language: 'ita', known: true },
  { title: 'Der Goalie bin ig', author: 'Pedro Lenz', language: 'ger', known: 'maybe' },
  { title: 'Die Reise nach Tripiti', author: 'Hans Ulrich Schaad', language: 'ger', known: 'maybe' },
  { title: 'Wanderungen im Safiental', author: 'Peter Donatsch', language: 'ger', known: 'maybe' },
  // Invented titles, by real and invented authors.
  { title: 'Der Uhrmacher von Solothurn', author: 'Martin Suter', language: 'ger', known: false },
  { title: 'Das Schweigen der Birken', author: 'Annelies Brunnhofer', language: 'ger', known: false },
  { title: 'The Lighthouse Accountant', author: 'Ian McEwan', language: 'eng', known: false },
  { title: 'Kluftingers letzter Winter', author: 'Volker Klüpfel', language: 'ger', known: false },
]

const client = new Anthropic()
const models = process.argv.length > 2 ? process.argv.slice(2) : [TEXT_MODEL]
let wrong = 0

for (const model of models) {
  const [input, output] = PRICES[model] ?? [NaN, NaN]
  const costs: number[] = []
  console.log(`\n## ${model}`)
  for (const book of BOOKS) {
    const answer = await client.messages.create(textMessage(book, model))
    const text = parseText(answer)
    const cost = (answer.usage.input_tokens * input + answer.usage.output_tokens * output) / 1e6
    costs.push(cost)
    const ok = book.known === 'maybe' || (text !== undefined && (text !== null) === book.known)
    if (!ok && model === TEXT_MODEL) wrong += 1
    console.log(`${ok ? 'ok   ' : 'WRONG'} ${book.title} (${book.author}), expected ${book.known}, ${answer.usage.input_tokens}+${answer.usage.output_tokens} tokens, $${cost.toFixed(5)}\n      ${text === undefined ? `unusable answer (${answer.stop_reason})` : text ?? 'no text'}`)
  }
  console.log(`Per book: $${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(5)} on average, $${Math.max(...costs).toFixed(5)} at most`)
}
if (wrong) {
  console.error(`${wrong} of ${BOOKS.length} answers were wrong`)
  process.exitCode = 1
}
