// Supabase Edge Function: looks every morning for new volumes of the series readers collect.
// Called by the scheduled GitHub workflow «Series check» with the shared token SERIES_CHECK_TOKEN, never by the app.
//
// For every account that has not switched the in-app hint off, or that switched push messages on:
// 1. finds the series of its books (DNB and Open Library by ISBN or title, else the title itself),
// 2. asks the DNB for each series with two or more books for volumes published in the last year or announced,
// 3. stores new ones in series_news, where the app shows them, and sends a push message to devices that want one.
// Only titles, authors and ISBNs go to the catalogues, never anything about the reader.
//
// Secrets: SERIES_CHECK_TOKEN, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (push only).
// SUPABASE_URL and SUPABASE_SECRET_KEYS (or the legacy SUPABASE_SERVICE_ROLE_KEY) are provided by Supabase.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import {
  collectedSeries, dnbSeriesQuery, dnbWorkQuery, newVolumes, reissued, parseDnbRecords, parseSeriesStatement, seriesOf, workKey,
  type CollectedSeries, type Series, type SeriesBook,
} from '../_shared/series.ts'

const DNB = 'https://services.dnb.de/sru/dnb'
const USER_AGENT = 'Lesenest/1.0 (+https://github.com/oliverchristen/lesenest)'
/** A book's series is looked up again after this many days (a later edition may name it). */
const LOOKUP_DAYS = 90
/** The run stops asking the catalogues after this long, to stay well within the function's time limit. */
const LOOKUP_BUDGET_MS = 60_000
const SERIES_BUDGET_MS = 110_000
const PARALLEL = 4
const PUSH_TTL_SECONDS = 7 * 24 * 3600

/** The project's secret key: the new kind where the project has one, else the legacy service role key. */
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    if (keys.default) return keys.default
  } catch { /* fall back below */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

/** What the run is doing, so a failure says where it happened. */
let step = 'start'

interface LibraryRow {
  user_id: string
  book: SeriesBook & { subjects?: string[] }
}

interface Reader {
  id: string
  locale: string
  inApp: boolean
  books: SeriesBook[]
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function sameToken(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given)
  const b = new TextEncoder().encode(expected)
  let diff = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

async function get(url: string): Promise<Response | null> {
  try {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) })
    return response.ok ? response : null
  } catch {
    return null
  }
}

async function dnb(query: string, max: number): Promise<SeriesBook[]> {
  const params = new URLSearchParams({ version: '1.1', operation: 'searchRetrieve', query, recordSchema: 'MARC21-xml', maximumRecords: String(max) })
  const response = await get(`${DNB}?${params}`)
  return response ? parseDnbRecords(await response.text()) : []
}

/** Runs the jobs a few at a time until all are done or the time is up; returns how many ran. */
async function runLimited(jobs: (() => Promise<void>)[], deadline: number): Promise<number> {
  let next = 0
  let done = 0
  const worker = async () => {
    while (next < jobs.length && Date.now() < deadline) {
      await jobs[next++]()
      done++
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  return done
}

function lookupKey(book: SeriesBook): string {
  return book.isbn ? `isbn:${book.isbn}` : `work:${workKey(book.title, book.authors)}`
}

/** The series of one book from the catalogues: its own DNB record, another edition, or Open Library. */
async function lookUpSeries(book: SeriesBook): Promise<Series | null> {
  if (book.isbn) {
    const own = (await dnb(`num=${book.isbn}`, 5)).find((b) => b.series)
    if (own?.series) return own.series
  }
  const query = dnbWorkQuery(book)
  if (query) {
    const work = workKey(book.title, book.authors)
    const editions = await dnb(query, 30)
    const edition = editions.find((b) => b.series && workKey(b.title, b.authors) === work)
    if (edition?.series) return edition.series
  }
  if (book.isbn) {
    const response = await get(`https://openlibrary.org/isbn/${book.isbn}.json`)
    const edition = response ? await response.json().catch(() => null) as { series?: string[] } | null : null
    const statement = edition?.series?.[0]
    if (statement) return parseSeriesStatement(statement)
  }
  return null
}

async function allUsers() {
  const users: { id: string; user_metadata?: Record<string, unknown> }[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < 1000) return users
  }
}

async function selectAll<T>(table: string, columns: string, filter: (q: any) => any): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(supabase.from(table).select(columns)).range(from, from + 999)
    if (error) throw error
    rows.push(...(data as T[]))
    if (data.length < 1000) return rows
  }
}

const MESSAGES: Record<string, { one: (series: string, title: string) => [string, string]; many: (n: number, titles: string) => [string, string] }> = {
  de: { one: (s, t) => [`Neuer Band: ${s}`, t], many: (n, t) => [`${n} neue Bände in deinen Serien`, t] },
  en: { one: (s, t) => [`New in ${s}`, t], many: (n, t) => [`${n} new books in your series`, t] },
  fr: { one: (s, t) => [`Nouveau tome : ${s}`, t], many: (n, t) => [`${n} nouveaux tomes dans tes séries`, t] },
  it: { one: (s, t) => [`Nuovo volume: ${s}`, t], many: (n, t) => [`${n} nuovi volumi nelle tue serie`, t] },
  rm: { one: (s, t) => [`Nov tom: ${s}`, t], many: (n, t) => [`${n} novs toms en tias seria`, t] },
}

function toAppBook(book: SeriesBook) {
  return {
    id: book.id,
    title: book.title,
    authors: book.authors,
    year: book.year,
    isbn: book.isbn,
    subjects: [],
    language: book.language,
    languages: book.language ? [book.language] : [],
    freeToRead: false,
    coverImage: book.isbn ? `https://covers.openlibrary.org/b/isbn/${book.isbn}-M.jpg` : undefined,
    source: 'dnb',
    series: book.series,
  }
}

Deno.serve(async (req) => {
  const started = Date.now()
  const token = Deno.env.get('SERIES_CHECK_TOKEN')
  if (!token) return json({ error: 'not configured' }, 503)
  if (req.method !== 'POST' || !sameToken(req.headers.get('x-check-token') ?? '', token)) return json({ error: 'forbidden' }, 403)
  try {
    return json(await check(started))
  } catch (error) {
    // Step and error message only (from the database or the catalogues): no reader data in the logs.
    const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : String(error)
    console.error('Series check failed', step, message.slice(0, 200))
    return json({ error: 'internal', step, message: message.slice(0, 200) }, 500)
  }
})

async function check(started: number) {

  // Who wants to hear about new volumes: the in-app hint is on unless switched off, push only where switched on.
  step = 'push subscriptions'
  const subscriptions = await selectAll<{ user_id: string; endpoint: string; p256dh: string; auth: string }>(
    'push_subscriptions', 'user_id, endpoint, p256dh, auth', (q) => q)
  const pushUsers = new Set(subscriptions.map((s) => s.user_id))
  step = 'users'
  const readers = new Map<string, Reader>()
  for (const user of await allUsers()) {
    const alerts = user.user_metadata?.series_alerts as { in_app_off_at?: string | null } | undefined
    const inApp = !alerts?.in_app_off_at
    if (!inApp && !pushUsers.has(user.id)) continue
    readers.set(user.id, { id: user.id, locale: String(user.user_metadata?.locale ?? 'de'), inApp, books: [] })
  }
  step = 'libraries'
  const ids = [...readers.keys()]
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await selectAll<LibraryRow>('library_books', 'user_id, book', (q) => q.in('user_id', ids.slice(i, i + 200)))
    for (const row of rows) readers.get(row.user_id)?.books.push(row.book)
  }

  // 1. Series of books whose catalogue record did not name one: from the cache, else from the catalogues.
  step = 'series lookups'
  const unknown = new Map<string, SeriesBook>()
  for (const reader of readers.values()) {
    for (const book of reader.books) if (!book.series && book.authors?.length) unknown.set(lookupKey(book), book)
  }
  const known = new Map<string, Series | null>()
  const keys = [...unknown.keys()]
  const fresh = new Date(Date.now() - LOOKUP_DAYS * 86_400_000).toISOString()
  for (let i = 0; i < keys.length; i += 200) {
    const { data } = await supabase.from('series_lookups').select('key, series_name, volume, checked_at').in('key', keys.slice(i, i + 200))
    for (const row of data ?? []) {
      if (row.checked_at < fresh) continue
      known.set(row.key, row.series_name ? { name: row.series_name, volume: row.volume ?? undefined } : null)
    }
  }
  const lookups: { key: string; series_name: string | null; volume: number | null; checked_at: string }[] = []
  const lookedUp = await runLimited([...unknown.entries()].filter(([key]) => !known.has(key)).map(([key, book]) => async () => {
    const series = await lookUpSeries(book)
    known.set(key, series)
    lookups.push({ key, series_name: series?.name ?? null, volume: series?.volume ?? null, checked_at: new Date().toISOString() })
  }), started + LOOKUP_BUDGET_MS)
  for (let i = 0; i < lookups.length; i += 500) await supabase.from('series_lookups').upsert(lookups.slice(i, i + 500))

  const seriesFor = (book: SeriesBook) => seriesOf(book.series ? book : { ...book, series: known.get(lookupKey(book)) ?? undefined })

  // 2. New volumes per series, asked once even when several readers collect it.
  step = 'catalogue'
  const collected = new Map<string, CollectedSeries[]>()
  const queries = new Map<string, CollectedSeries>()
  for (const reader of readers.values()) {
    const series = collectedSeries(reader.books, seriesFor)
    collected.set(reader.id, series)
    for (const s of series) if (!queries.has(s.key)) queries.set(s.key, s)
  }
  const catalogue = new Map<string, SeriesBook[]>()
  const checked = await runLimited([...queries.values()].map((s) => async () => {
    const records = await dnb(dnbSeriesQuery(s), 50)
    // The series query shows the newest editions; a volume found there may be an old one reissued.
    // Its other editions tell: drop it if any appeared before the last year.
    const candidates = newVolumes({ ...s, lastVolume: undefined, lastYear: undefined, languages: [] }, records, [])
    const reissues = new Set<string>()
    for (const volume of candidates.slice(0, 6)) {
      const query = dnbWorkQuery(volume)
      if (query && reissued(volume, await dnb(query, 30))) reissues.add(workKey(volume.title, volume.authors))
    }
    catalogue.set(s.key, records.filter((r) => !reissues.has(workKey(r.title, r.authors))))
  }), started + SERIES_BUDGET_MS)

  // 3. Store what is new for each reader; push to the devices of readers who asked for it.
  step = 'storing news'
  let found = 0
  let pushed = 0
  for (const reader of readers.values()) {
    const rows = (collected.get(reader.id) ?? []).flatMap((s) =>
      newVolumes(s, catalogue.get(s.key) ?? [], reader.books)
        .map((book) => ({ user_id: reader.id, id: book.id, series_name: s.name, book: toAppBook(book) })))
    if (!rows.length) continue
    const { data: inserted, error } = await supabase.from('series_news')
      .upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: true }).select('id, series_name, book')
    if (error) {
      console.error('Storing series news failed', error.message)
      continue
    }
    found += inserted?.length ?? 0
    if (!inserted?.length || !pushUsers.has(reader.id)) continue
    pushed += await push(reader, inserted, subscriptions.filter((s) => s.user_id === reader.id))
  }

  return { readers: readers.size, lookedUp, series: queries.size, checked, found, pushed, seconds: Math.round((Date.now() - started) / 1000) }
}

let vapidReady: boolean | null = null

function vapid(): boolean {
  if (vapidReady !== null) return vapidReady
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  vapidReady = Boolean(publicKey && privateKey)
  if (vapidReady) webpush.setVapidDetails('mailto:lesenest@proton.me', publicKey!, privateKey!)
  else console.error('VAPID keys are not set: no push messages are sent.')
  return vapidReady
}

async function push(reader: Reader, news: { series_name: string; book: { title: string } }[], devices: { endpoint: string; p256dh: string; auth: string }[]): Promise<number> {
  if (!vapid()) return 0
  const texts = MESSAGES[reader.locale] ?? MESSAGES.de
  const [title, body] = news.length === 1
    ? texts.one(news[0].series_name, news[0].book.title)
    : texts.many(news.length, news.slice(0, 4).map((n) => n.book.title).join(', '))
  const payload = JSON.stringify({ title, body, url: './#library', tag: 'series-news' })
  let sent = 0
  for (const device of devices) {
    try {
      await webpush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, { TTL: PUSH_TTL_SECONDS, urgency: 'low' })
      sent++
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      // The browser dropped the subscription (app removed, permission withdrawn): forget the device.
      if (status === 404 || status === 410) await supabase.from('push_subscriptions').delete().eq('endpoint', device.endpoint).eq('user_id', reader.id)
      else console.error('Push failed', status ?? (error instanceof Error ? error.message.slice(0, 120) : 'unknown'))
    }
  }
  return sent
}
