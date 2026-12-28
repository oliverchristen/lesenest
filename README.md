# Lesenest

A cosy 3D library in the browser. Find books across several catalogues, collect them on shelves in a long,
softly lit library corridor, and read free books straight from the reading corner – with a black cat on the
window sill and the weather outside the window.

The UI speaks German (default), English, French, Italian and Romansh.

## Features

- **Search** across [Open Library](https://openlibrary.org), the
  [German National Library (DNB)](https://www.dnb.de) and [Project Gutenberg](https://www.gutenberg.org)
  at once, and for Romansh books also [Helveticat](https://helveticat.nb.admin.ch), the catalogue of the Swiss
  National Library. Duplicates are merged, editions are grouped per work and study guides rank below the book itself.
  Filters: title, author, genre, language and "free to read".
- **Barcode scanner**: the camera button next to the search reads the ISBN barcode on the back of a book
  (native `BarcodeDetector` where available, otherwise ZXing compiled to WebAssembly, bundled with the app).
  A typed ISBN works too. A single match opens the book straight away.
- **3D library** (three.js): shelves per genre on both sides of a corridor, created automatically for the genres
  you own. Tap a book and it slides out of the shelf and opens; "read now" sends it flying onto the table by the
  armchair.
- **Way in**: at the start the camera flies down to the chalet, the door opens and the visitor steps inside
  (about 6 s, the first time in a browser session; later starts only open the door). A tap, a key or «Skip» ends it;
  reduced motion and weak devices just fade the room in. The welcome tour and the guide wait until the visitor is inside.
- **Search in your own library**: by title, author, series or ISBN, in the 3D room and the list. Other books fade;
  picking a match walks to its shelf and takes the book out.
- **Reading status**: read, currently reading, want to read. Wish-list and current books lie on the table.
- **Milestones and badges**: the room fills up as the library grows (a globe at 5 books, then fairy lights, a
  grandfather clock, a second reading chair, a library ladder, a chandelier and at 500 a spiral staircase up to the
  gallery). A board of badges on the back wall rewards reading, sorting and discovering, plus seven hidden silly
  ones shown as «?» until found. Badges are kept in the browser.
- **Light and dark**: the interface and the 3D room follow the system setting; weather: snow, sunny, rain, clear night.
- **Seasons**: the landscape around the chalet and outside the window follows the calendar: blossom in spring, green
  meadows in summer, coloured leaves in autumn, snow in winter. When it snows, it is white in any season.
- **Accounts** (optional): sign in with an emailed link, the library syncs across devices.
  Hosting: Cloudflare Pages and Supabase in Zurich, see [docs/hosting.md](docs/hosting.md).
- **New volumes of your series**: with an account, a daily check reports new or announced volumes of series you
  own two or more books of, in the app (on by default) and, if switched on, as a push message.
- **Welcome tour**: on the first visit a short tour with animated demos explains search, scanner, shelves and
  the 3D room, and can start an example search. The footer link "Introduction" opens it again.
- **Similar books**: the details of a book show others like it, picked by Claude (marked as such) or else found by
  shared subjects at Open Library, in the same language and without what the reader already has or dismissed.
- **Short texts**: books no catalogue describes in their own language get a few sentences written by Claude, marked as AI
  text; books it does not know get none.
- **Own cover photos**: a library book without a cover in the catalogues can get a photo the reader takes or chooses.
- **Buy links** to Galaxus and Orell Füssli.

## Getting started

Requires Node.js 22 (see `.nvmrc`).

```bash
npm install
npm run dev           # development server
npm run check         # type check, lint and unit tests
npm run build         # static build in dist/
npm run build:single  # one self-contained dist/index.html that opens by double-click
```

The library is stored in the browser's `localStorage` for now. Accounts and cloud storage are planned.

## Project structure

| Path | Contents |
| --- | --- |
| `src/api/` | Catalogue clients (`openLibrary`, `dnb`, `helveticat`, `gutenberg`), the MARC records of the libraries (`marc.ts`) and the merging search (`search.ts`) |
| `src/scanner/` | ISBN validation and conversion, barcode detector selection |
| `src/backend/` | Server interface (`types.ts`) and its Supabase implementation, sign-in hook |
| `src/series/` | New volumes of a series: loading them, push subscription (series logic in `supabase/functions/_shared/`) |
| `src/storage/` | Library storage: browser copy, diff and merge for syncing with the server |
| `supabase/migrations/` | Database tables and access rules |
| `src/library/` | Library state (`useLibrary`), categories, shelf matching, languages |
| `src/room/` | The 3D scene: layout maths, furniture, outdoor landscape, textures, themes |
| `src/components/` | React views: search, library, 3D room, book detail / opened book |
| `src/locales/` | UI texts (`de`, `en`, `fr`, `it`, `rm`) |

More background in [docs/architecture.md](docs/architecture.md).

## Conventions

- Code, identifiers and comments are in English; user-facing text lives only in `src/locales/` (legal texts in `src/legal/`, German prevails).
- German is the default UI language. Translations other than German are machine-made.
- CI runs type check, lint, unit tests and the single-file build on every push and pull request.

## Contributing

Issues and pull requests are welcome. Please run `npm run check` before opening a pull request.

## Data sources

Book data comes from [Open Library](https://openlibrary.org) (Internet Archive), the
[Deutsche Nationalbibliothek](https://www.dnb.de) (metadata under CC0), the [Swiss National Library](https://www.nb.admin.ch/en/open-data-policy-en) (metadata free to use)
and [Project Gutenberg](https://www.gutenberg.org).
Lesenest is not affiliated with any of them, nor with Galaxus or Orell Füssli. The font (Figtree) is bundled
with the app under the SIL Open Font License.

## Licence

Lesenest is free and its source code is open. It is under the
[GNU Affero General Public License 3.0](LICENSE) (AGPL-3.0): everyone may use, change and pass on Lesenest, also
for commercial purposes. Anyone who passes on a changed version, or offers it to others over a network, must also give
them the source code of that version under the same licence.

Copyright © 2026 Oliver Christen
