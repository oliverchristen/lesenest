# Architecture

Lesenest is a static single-page app (React 19, TypeScript, Vite). There is no backend yet; all catalogue calls
go straight from the browser to public APIs that allow cross-origin requests.

## Search

`src/api/search.ts` queries the catalogues in parallel and tolerates any of them failing:

| Source | Used for | Notes |
| --- | --- | --- |
| Open Library | General search, covers, descriptions | Picks the edition in the chosen language |
| DNB (SRU, MARC21-XML) | German books Open Library misses | No covers or blurbs; editions are grouped per work, audiobooks and study material dropped |
| Helveticat (SRU, MARC21-XML) | Romansh books only | Swiss National Library; journal articles are dropped |
| Project Gutenberg (OPDS) | Free public-domain books | Read link points to the Gutenberg HTML edition |

Texts are only shown in the language of the book. Open Library's descriptions are often English, even for German
editions: such a text stays hidden (`foreign`), and the app offers two free ways out
(`src/components/BookDescription.tsx`): a translation on the device where the browser has the Translator API
(`src/library/translate.ts`), and for German books a link to the publisher's blurb at the DNB (`src/api/blurb.ts`).
Where there is no text in the book's language, a short one written by Claude is shown and marked as such
(`src/api/bookText.ts`, see [hosting.md](hosting.md#short-texts-about-books)); a new one is written only
when the details open. The DNB blurbs are never sent to the model.
The blurbs are only linked, not shown: they belong to the publishers, and their page sends no CORS headers.

Results are scored by how well title or author match, plus a popularity signal per source (Open Library's
rank, number of DNB editions), then merged by normalised title + author surname or ISBN.

The language filter goes by an edition's first language. Romansh is the exception: many Romansh books are bilingual
and list the other language first, so there any listed language counts. Open Library gets Romansh as `language:roh`
inside the query, because its `lang` parameter does not know the language; Project Gutenberg has no Romansh books and is not asked.

## Descriptions ahead of time

A book should open with its text. `prefetchDetails` (`src/api/openLibrary.ts`) fetches what the details show for the
first search results, the suggestions and a book being taken out; `src/library/useDescriptionPreload.ts` fetches the
texts of the library's 200 most likely books once the visitor is inside, unless the browser saves data. Twenty books
share one request, at most two run at once. The answers, also «no text», are kept in `lesenest/descriptions`
(`src/api/descriptionStore.ts`), so a book is asked for about every two months. AI texts already stored are looked up
ahead of time too, but a new one is only ever written when a reader opens the book, because that costs money.

## Library state

`src/library/useLibrary.ts` holds books and shelves. Without an account they live in `localStorage`
(`my-library/v1`, schema `version: 2`). With an account the server copy is the truth:

- On sign-in the server library is loaded and a guest library from before is merged into it once
  (server wins where both hold the same book), then the guest copy is cleared.
- Every change is turned into a diff (`src/storage/diff.ts`) and sent as upserts and deletes.
- A local copy per account (`lesenest/account/<id>`) is shown while the server copy loads.
- What the server last confirmed is kept in `lesenest/account/<id>/synced`. Local edits since then (made
  while loading, offline or after a failed save) are replayed on the server copy when it loads, so
  they are not lost, and books removed locally stay removed. Removals from other devices still win
  over an unchanged local copy.
- If a save fails, the status turns to `error`; "Try again" reloads and re-sends the local changes.

The server is reached only through the `Backend` interface in `src/backend/types.ts`; see
[hosting.md](hosting.md).

Shelves marked `auto` are created for a genre when the first book of that genre arrives and removed when they
run empty. Books moved by hand are `pinned` and never re-sorted automatically.

## Own cover photos

Where the catalogues have no cover, the details of a library book offer to add a photo (`CoverPhoto.tsx`). The app
shrinks it to at most 1024 px, which also drops its metadata such as the location. The book only holds the photo's random
id (`LibraryBook.ownCover`), which syncs with the library; the photo itself is in IndexedDB, because `localStorage` is too
small, and with an account also in the table `own_covers`, readable only by its owner (`src/cover/ownCovers.ts`).
`useOwnCoverSync` uploads photos the account lacks, also those from before signing in, and tries again on the next
visit or when the device is back online. A database trigger deletes a photo once its book is removed or shows another one.

## Spine lettering

Titles run along the spine in the direction usual for the book's language, in the room and on the flat shelves:
German, French, Italian and Romansh from foot to head, English and all others from head to foot. Books without a
known language are lettered like German ones. The rule is `spineDirection` in `src/library/languages.ts`.

## Page counts

Spines are as thick as the page count says. `src/library/usePageCounts.ts` fills in counts a book was saved without, a
few books at a time while the app is open. `src/api/pageCount.ts` asks for the book's own record first, then its ISBN,
then for the same title and author. Books without a count anywhere are noted in `lesenest/pages-tried` and asked for
again after 30 days; failed requests are repeated on the next visit.

## Search in the library

`src/library/searchLibrary.ts` is pure and unit-tested: it matches the reader's own books by title, author, series or
ISBN, ignoring case and accents, without any network call. `LibrarySearch` shows the matches in both views. Picking one
takes the book out: in the room `LibraryScene.fetchBook` walks up to it first, on the flat shelves the page scrolls to it.

## Goodreads import and ratings

Goodreads has no API any more, so `src/import/goodreads.ts` reads its library export (CSV, «My Books → Import and
export»): ISBN, title, authors, the exclusive shelf as reading status, the reader's stars and the dates read and
added. The file never leaves the device. `src/import/resolve.ts` looks each book up in the catalogues, four at a
time (by ISBN, then by title and author), for its cover and genre; a book no catalogue knows is kept as it is in the
export, with an id `goodreads/<id>`. Books already in the library keep their status and only get what they lacked.

`LibraryBook.rating` (1 to 5) and `readAt` travel in the `book` jsonb column, so they need no migration. A rating
also changes a book's weight in the taste profile for suggestions.

## 3D room

`src/room/layout.ts` is pure maths and unit-tested: it turns shelves and books into positions. `LibraryScene`
renders them with three.js, animates books between positions, and handles walking, picking and presenting a
book. The corridor never ends: beyond the user's shelves it repeats every 27 m (shelf units, beams, lamps
and floor tiles all fit that period), and the camera steps back one period once it is a period deep, which
looks identical; walking back moves it forward again by the same periods, so the way back is as long as
the way in. A fixed pool of lamp lights follows the camera so the light count never changes. `themes.ts` holds the room's light and dark palettes; the room follows the system setting and is rebuilt when it changes. `matte.ts` gives every surface a plain matte material.

## Suggestions

`src/suggestions/taste.ts` is pure and unit-tested: it turns the library into a taste profile (favourite
authors and telling subjects, weighted by reading status) and ranks candidates. `openLibrary.ts` fetches the
candidates (or well-liked books in the reader's language, free classics first, below three books), and `useSuggestions` caches the
row per day and library in localStorage. With AI suggestions switched on, the Edge Function `suggest-books`
returns titles with reasons, which are looked up in Open Library for covers. Books with adult subjects are
never suggested and are hidden from search results unless the reader shows them (`src/search/youthFilter.ts`).
Only books with an edition in the reader's language or in English and with title and author in Latin letters are suggested, and only
when there is a text about them in the book's own language. `withOwnText` checks that for up to 50 books per request.

`similar.ts` fills the row «Similar books» in the details of a book. Claude picks the books, once per book for all
readers (see [hosting.md](hosting.md#similar-books)). A pick is only shown when a catalogue lists it with the same title
and author in the book's language, so an invented one never appears; the rules for language and texts apply as well.
Without picks (book unknown to the model, nobody signed in, daily limit, failure) or when fewer than two of them pass,
the subjects decide. Open Library has no ready-made recommendations, so the app searches for books that share the book's telling subjects and ranks them: a rare shared
subject counts more than a common one, the same genre and well-known books count extra. A shared format (comic) or
genre alone is no likeness, and neither is a single other subject: a missing row is better than a wrong one. Books by
the same author always pass. At most two books per author.
The same rules for language and texts apply, German texts at the DNB included. The first searches
ask only for light fields, because editions make Open Library's answers several times slower; only the best 40 works
are loaded in full. Books with hardly any subjects borrow those of the author's other books. Requests that fail or hang are sent again, and finds are kept in localStorage for a day,
Claude's picks for 30.
With fewer than two good matches the row stays away. A similar book opens on top of the first one
(`App.tsx`); `useCloseOnBack` keeps one history entry per open overlay.

The app shows no Cyrillic: Open Library names Russian authors and works in the original, so
`src/library/script.ts` writes names in the German transcription («Fjodor Dostojewski»). Search results with
a Cyrillic title are dropped, except for a scanned ISBN. Saved books are only changed for display, not in storage.

## New volumes of a series

`supabase/functions/_shared/series.ts` is pure, shared by the app and the Edge Function, and unit-tested
(`src/series/series.test.ts`): it reads series from DNB records (MARC 830/490/800, leaving out publisher series
such as «Piper 4511»), from statements like «Kluftinger-Krimi ; 5» and from titles, groups a library into the
series it holds two or more books of, and picks the new volumes from catalogue records. Search results carry
the series in `Book.series`. The daily function `check-series` stores what it finds in `series_news`;
`src/series/useSeriesNews.ts` loads it, and `SeriesNewsPanel` shows it above the library. Push messages are
shown by the service worker (`src/pwa/serviceWorker.ts`); `src/series/push.ts` subscribes the device.

## Home screen offer

On a phone that is not running Lesenest from the home screen yet, `src/pwa/install.ts` decides whether to
offer the installation: from the third book on, in place of a guide nudge and never during the way in or the
welcome tour. Chromium's `beforeinstallprompt` is kept from the start and opened by «Install»; on iPhone and
iPad the card shows the two taps in Safari's share menu. «Later» rests the offer for 14 days, and after the
second «Later» it never returns. The same steps are shown in the push settings on iPhone, where push needs
the installed app.

Chrome on Android 8 and older installs an app shell that crashes on start: its code is in DEX format 039, which
needs Android 9. There the card shows how to add a shortcut from Chrome's menu instead. The Android version comes
from the User-Agent Client Hints, because Chrome's user agent string names Android 10 on every device.

## New version while open

The build writes its commit into `dist/version.txt`. An open page compares it with its own commit when it comes to
the front or online and every five minutes (`src/pwa/newVersion.ts`), and shows a note with a reload button
(`src/components/NewVersion.tsx`). A closed note comes back only with the next version. The service worker never
stores `version.txt`.

## Planned

- Cover recognition as a server-side function, so the AI key stays off the client.
