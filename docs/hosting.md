# Hosting

| Part | Service | Where |
| --- | --- | --- |
| Web app (static files) | Cloudflare Pages | global CDN |
| Accounts and libraries | Supabase (Postgres, Auth) | Central Europe, Zurich (`eu-central-2`) |

The app talks to the server only through `src/backend/types.ts`. `src/backend/supabase.ts` is the one
implementation; moving to another provider means writing a second one. The tables are plain Postgres
(`supabase/migrations/`), so the data can be exported with `pg_dump` at any time.

Without server settings the app still runs on its own and keeps the library in the browser
(this is how the single-file build works).

## One-time setup

### 1. Supabase

1. Create an account at [supabase.com](https://supabase.com) and a new project:
   name `lesenest`, region **Central Europe (Zurich)**. Keep the database password in your password manager.
2. Database tables: the CI job *Update database and Supabase functions* (`functions`) applies every file in `supabase/migrations/` with `supabase db push` on each
   push to `main`, once the GitHub secrets `SUPABASE_ACCESS_TOKEN` (see the AI section below) and `SUPABASE_DB_PASSWORD`
   (the database password from step 1; **Project Settings → Database → Reset database password** if it is lost) are set.
   Without them, run the files by hand in the **SQL Editor**, in order. Every migration must stay safe to run on a
   database that already has it (`if not exists`, `create or replace`, `drop policy if exists`), because files run by
   hand are run once more by CI.
3. **Authentication → Sign In / Providers → Email**: keep it enabled (sign-in works with an emailed link or a 6-digit
   code, no password; the code is what signs in the iOS home-screen app).
4. **Authentication → URL Configuration**:
   - Site URL: the Pages address, e.g. `https://lesenest.pages.dev`
   - Redirect URLs: `https://lesenest.pages.dev/**`, `https://*.lesenest.pages.dev/**`, `http://localhost:5173/**`
5. **Authentication → Emails**: the CI job `functions` uploads the templates from `supabase/templates/`; without it,
   paste them by hand (see the README there).
6. **Project Settings → API Keys**: note the project URL and the **publishable** key.
   Never use the secret key in the app.
7. Email delivery: Supabase's built-in mail server only sends to members of your Supabase organisation and
   only a few mails per hour. Free projects created on or after 3 June 2026 also cannot change the email
   templates while they use it, so their emails lack the sign-in code and the iOS home-screen app cannot sign in
   ([changelog](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)).
   Older projects keep editable templates. Either way, add your own SMTP server before inviting others; see
   [Own mail server (SMTP)](#own-mail-server-smtp) below.

### Own mail server (SMTP)

Works on the free plan and makes the email templates editable again. In Supabase:
**Authentication → Emails → SMTP Settings → Enable custom SMTP**, fill in the fields below and save. Afterwards
**Authentication → Rate Limits** allows 30 emails an hour by default; raise it if needed.

**Gmail (simplest, no own domain)**: about 500 emails a day, sender is your Gmail address.

1. In the Google account, switch on 2-step verification, then create an app password under
   [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
2. Supabase fields: host `smtp.gmail.com`, port `587`, username and sender email your Gmail address,
   password the 16-character app password, sender name `Lesenest`.

**Brevo (better delivery, needs an own domain)**: 300 emails a day on the free plan.

1. Create an account at [brevo.com](https://www.brevo.com), then under **Senders, Domains & Dedicated IPs** add
   your domain and enter the SPF and DKIM records it shows at your domain provider.
2. **Settings → SMTP & API → SMTP**: generate an SMTP key.
3. Supabase fields: host `smtp-relay.brevo.com`, port `587`, username your Brevo login email, password the SMTP
   key, sender email an address on the verified domain (e.g. `no-reply@your-domain.ch`), sender name `Lesenest`.

Then run the workflow *Check and deploy* once by hand (Actions → Run workflow on `main`) so the CI job uploads
the templates, or paste them as described in `supabase/templates/README.md`.

### 2. Cloudflare

1. Create an account at [cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Copy the **Account ID** (dashboard, right-hand column of *Workers & Pages*, or *Account home → ⋯ → Copy account ID*).
3. **My Profile → API Tokens → Create Token → Custom token**: permission *Account · Cloudflare Pages · Edit*,
   limited to your account. Copy the token.

The Pages project is created by the first deployment, so nothing else is needed in the dashboard.
The repository is not connected to Cloudflare directly: it uses SHA-256 object IDs, which Cloudflare's
Git integration does not handle, so GitHub Actions builds and uploads the site instead.

### 3. GitHub

Repository → **Settings → Secrets and variables → Actions**:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` | the token from Cloudflare |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | the account ID |
| Variable | `SUPABASE_URL` | project URL from Supabase |
| Variable | `SUPABASE_PUBLISHABLE_KEY` | publishable key from Supabase |

Every push to `main` then runs the checks and deploys. Until the secrets exist the job *Deploy website (Cloudflare)* is skipped. Each job writes a short summary on the run's page: what it did, or what it skipped and why.

## Local development with accounts

Copy `.env.example` to `.env.local`, fill in the two Supabase values and run `npm run dev`.

## Security headers

`npm run build` writes `dist/_headers`, which Cloudflare Pages sends with every page: a Content-Security-Policy
and a few related headers (`src/build/headers.ts`). The policy allows only the app itself, the catalogue APIs,
the cover image hosts and the Supabase project from `VITE_SUPABASE_URL`. When the app starts loading something
from a new host, add that host there, or the browser blocks it.

## Cover recognition with AI

The scanner first reads a cover on the device (Tesseract, served from `dist/ocr/`). When that finds no title,
signed-in users can, after a confirmation, have the photo read by Claude through the Edge Function
`supabase/functions/read-cover`. The Anthropic API key lives only in the function's secrets; each user gets
100 readings a day (`supabase/migrations/20261212170000_cover_readings.sql`).

1. Create an API key at [platform.claude.com](https://platform.claude.com) (API keys) and set up billing there.
   A reading costs about a tenth of a Rappen.
2. GitHub → repository secret `ANTHROPIC_API_KEY` with that key. CI copies it into the function's secrets in
   Supabase on every deployment, so it is kept in one place with the other secrets.
3. The table for the daily limit comes with the migrations (step 2 of the Supabase setup).
4. Supabase → **Account → Access Tokens**: create a token scoped to the `lesenest` project with these permissions
   (a token cannot be changed later, only replaced):
   - Project settings: read and write
   - Auth config: read and write (sign-in emails)
   - Edge Functions: read and write
   - Edge function secrets: read and write
   - Connection pooling: read only (database migrations)
   - API keys and API key secrets: read only (used by the Supabase CLI)

   GitHub → repository secret `SUPABASE_ACCESS_TOKEN` with it.
   The next push to `main` deploys the function (job *Update database and Supabase functions* in the workflow *Check and deploy*).

Until then the AI button reports that the service is not available; on-device reading keeps working.

## Book suggestions

The «For you» row on the start page works without a server: the browser searches Open Library for the
reader's favourite authors and subjects (`src/suggestions/`). Signed-in readers who switch on AI suggestions
(dated consent and an 18+ confirmation in the user metadata `ai_suggestions`) also get suggestions with a
reason from Claude through the Edge Function `supabase/functions/suggest-books`, at most once a day per device
and 5 times a day per account (`supabase/migrations/20261213090000_ai_suggestions.sql`). Only titles and
authors are sent; the function checks the consent itself.

1. Supabase → **SQL Editor**: run `supabase/migrations/20261213090000_ai_suggestions.sql`.
2. The function is deployed by CI with `read-cover`, using the same `ANTHROPIC_API_KEY`.

A round costs about half a Rappen. Until the migration has run, the AI round fails quietly and the row shows
the catalogue suggestions.

## Short texts about books

Books without a description in their own language get a short text written by Claude (Edge Function
`supabase/functions/book-text`, prompt in `supabase/functions/_shared/bookText.ts`). Each text is written once and
stored in `book_texts`, which everyone may read (`supabase/migrations/20261228090000_book_texts.sql`). Books the
model does not know are stored without a text. To have a text written again, delete its row.

New texts are only written for signed-in readers: at most 30 a day per account and 100 a day for all accounts
together, which caps the bill. A new text costs about 0.7 US cents, a book without one 0.3 (Claude Opus 5.6, measured in
December 2026), so at most about 22 US dollars a month. Both limits are constants in the function. It is deployed by CI with `read-cover` and
uses the same `ANTHROPIC_API_KEY`.

The workflow *Check the AI book texts* (`.github/workflows/book-texts-eval.yml`) runs on pull requests that change the
prompt. It writes texts for sample books, fails when an invented book gets one, and logs the cost per book.

## Similar books

The row «Similar books» in the details of a book is picked by Claude (Edge Function `supabase/functions/similar-books`,
prompt in `supabase/functions/_shared/similarBooks.ts`). The picks for a book are made once and stored in
`similar_books`, which everyone may read (`supabase/migrations/20261228110000_similar_books.sql`); books the model does
not know are stored without picks. To have a book picked for again, delete its row.

As with the short texts, new picks are only made for signed-in readers, at most 30 a day per account and 100 a day for
all accounts together. A book costs about 0.9 US cents (Claude Sonnet 5.6, measured
in December 2026; Opus 5.6 took 1.4 for picks no better), so at most about 28 US dollars a month.
CI deploys the function with the others, with the same `ANTHROPIC_API_KEY`.

The workflow *Check the AI picks of similar books* (`.github/workflows/similar-books-eval.yml`) runs on pull requests that
change the prompt. It picks for sample books, fails when an invented book gets picks, and logs the cost per book.

## New volumes of a series

Signed-in readers see new volumes of the series they collect (two or more books of one author in one series) above
the library, with a dot on the Library tab. The hint is on unless switched off in the account menu; push messages
are off until switched on per device.

- **Daily check:** the workflow *Find new series volumes* (`.github/workflows/series-check.yml`) calls the Edge Function
  `supabase/functions/check-series` every day at 07:17 Zurich time, summer and winter (the schedule's `timezone`). A volume is reported once: `series_news` holds one row per reader and volume, and only newly inserted rows lead to a hint or a push message. It finds each book's series (DNB record by ISBN or
  another edition, Open Library, else the title), asks the DNB for volumes of each series from the last year or
  announced, and stores new ones in `series_news` (`supabase/migrations/20261213110000_series_news.sql`).
  Series lookups are cached in `series_lookups` for 90 days, so later runs ask the catalogues much less.
- **Push:** standard Web Push with VAPID keys, no third-party account. On iPhone and iPad only when Lesenest is
  installed on the home screen (iOS 16.4 or later).

Setup, once:

1. VAPID keys: run `npx web-push generate-vapid-keys` on your computer.
   GitHub → repository **variable** `VAPID_PUBLIC_KEY` with the public key, repository **secret** `VAPID_PRIVATE_KEY`
   with the private key. Never put the private key anywhere else.
2. GitHub → repository **secret** `SERIES_CHECK_TOKEN` with a long random string (e.g. `openssl rand -hex 32`).
   Only the daily workflow knows it; the function refuses calls without it.
3. Merge to `main`: CI applies the migration, copies the three values into the function secrets, deploys
   `check-series` and builds the app with the public key. To run a check right away:
   **Actions → Find new series volumes → Run workflow**. The log shows only counts.

Without the VAPID keys the in-app hint still works and the app offers no push; without `SERIES_CHECK_TOKEN`
the check does not run.

## Later

- Custom domain: add it in Cloudflare Pages and as Site URL in Supabase.
