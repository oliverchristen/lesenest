// Supabase Edge Function: picks books like a given one, with Claude.
// Every pick is stored in similar_books and made only once; the app reads stored picks straight from that table
// and calls this function only when there is none. Only title, author and language of the book are passed on to
// the Anthropic API, nothing about the reader.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets): ANTHROPIC_API_KEY.
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SECRET_KEYS (or the legacy SUPABASE_SERVICE_ROLE_KEY) are
// provided by Supabase.

import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { textKey, textRequest } from '../_shared/bookText.ts'
import { SIMILAR_MODEL, parseSimilar, similarMessage } from '../_shared/similarBooks.ts'

/** New picks a day: per reader, and for all readers together. The second one caps the bill. */
const DAILY_LIMIT = 30
const DAILY_LIMIT_ALL = 100

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

/** The project's secret key: the new kind where the project has one, else the legacy service role key. */
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    if (keys.default) return keys.default
  } catch { /* fall back below */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
}

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  // Signed-in users only: every new pick costs money.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'signin' }, 401)

  const book = textRequest(await req.json().catch(() => null))
  if (!book) return json({ error: 'input' }, 400)

  const key = textKey(book)
  const { data: stored, error: readError } = await admin.from('similar_books').select('books').eq('key', key).maybeSingle()
  if (readError) return json({ error: 'storage' }, 500)
  if (stored) return json({ books: stored.books })

  const { data: allowed, error: limitError } = await admin.rpc('claim_similar_books', { caller: user.id, reader_limit: DAILY_LIMIT, total_limit: DAILY_LIMIT_ALL })
  if (limitError) return json({ error: 'limit' }, 500)
  if (!allowed) return json({ error: 'limit' }, 429)

  try {
    const answer = await anthropic.messages.create(similarMessage(book))
    const books = parseSimilar(answer)
    if (books === undefined) {
      // A declined or cut-off answer: no books this time, and nothing is stored.
      console.error('No usable answer', answer.stop_reason, answer.usage.output_tokens)
      return json({ books: null })
    }
    // null is stored too, so a book the model does not know is not paid for again.
    const { error } = await admin.from('similar_books').upsert({ key, books, model: SIMILAR_MODEL }, { ignoreDuplicates: true })
    if (error) console.error('Books not stored', error.message)
    return json({ books })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 503)
    if (error instanceof Anthropic.APIError) {
      console.error('Anthropic API error', error.status, error.message)
      return json({ error: 'upstream' }, 502)
    }
    // Anything else still gets a JSON answer with CORS headers, so the browser sees the error instead of a CORS failure.
    console.error('Unexpected error', error instanceof Error ? `${error.name}: ${error.message.slice(0, 200)}` : String(error))
    return json({ error: 'internal' }, 500)
  }
})
