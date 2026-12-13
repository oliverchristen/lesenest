// Supabase Edge Function: reads title and author from a photo of a book cover with Claude.
// Called by the app only when the on-device text recognition found nothing and the user agreed.
// The photo is passed straight through to the Anthropic API and is not stored here.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets): ANTHROPIC_API_KEY.
// SUPABASE_URL and SUPABASE_ANON_KEY are provided by Supabase.

import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0'
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.20.0/helpers/zod'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@4'

/** Photos larger than this (base64, about 1.5 MB of JPEG) are refused; the app sends ~1024 px. */
const MAX_IMAGE_CHARS = 2_000_000
const DAILY_LIMIT = 100

const Cover = z.object({
  found: z.boolean().describe('false when the photo shows no book cover or no readable title'),
  title: z.string().describe('The book title as printed, with subtitle only if it is part of the title'),
  author: z.string().describe('The author name(s) as printed, empty if none is visible'),
})

const PROMPT = `This is a photo of the front cover of a book. Read the book's title and author exactly as printed.
Ignore publisher names, series names, prices, quotes and taglines. Do not guess a title that is not visible.`

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  // Signed-in users only, and only so many photos a day: every reading costs money.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'signin' }, 401)

  const { image } = await req.json().catch(() => ({ image: null }))
  if (typeof image !== 'string' || image.length === 0 || image.length > MAX_IMAGE_CHARS || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return json({ error: 'image' }, 400)
  }

  const { data: allowed, error: limitError } = await supabase.rpc('claim_cover_reading', { daily_limit: DAILY_LIMIT })
  if (limitError) return json({ error: 'limit' }, 500)
  if (!allowed) return json({ error: 'limit' }, 429)

  try {
    const response = await anthropic.messages.parse({
      model: 'claude-haiku-5-5',
      max_tokens: 1024,
      // Reading a cover is a simple task: Haiku at low effort is quick and cheap.
      output_config: { effort: 'low', format: zodOutputFormat(Cover) },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
          { type: 'text', text: PROMPT },
        ],
      }],
    })
    const cover = response.stop_reason === 'refusal' ? null : response.parsed_output
    if (!cover || !cover.found || !cover.title.trim()) return json({ found: false })
    return json({ found: true, title: cover.title.trim(), author: cover.author.trim() })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 503)
    if (error instanceof Anthropic.APIError) {
      console.error('Anthropic API error', error.status, error.message)
      return json({ error: 'upstream' }, 502)
    }
    // Anything else (an unreadable answer, a bug) still gets a JSON answer with CORS headers, so the
    // browser sees the error instead of a CORS failure. Only the kind of error is logged, no content.
    console.error('Unexpected error', error instanceof Error ? `${error.name}: ${error.message.slice(0, 200)}` : String(error))
    return json({ error: 'internal' }, 500)
  }
})
