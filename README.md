# Lesenest

A cosy 3D library in the browser. Find books across several catalogues, collect them on shelves in a long,
softly lit library corridor, and read free books straight from the reading corner – with a black cat on the
window sill and the weather outside the window.

The UI speaks German (default), English, French, Italian and Romansh.

## Features

- **Search** across [Open Library](https://openlibrary.org), the
  [German National Library (DNB)](https://www.dnb.de) and [Project Gutenberg](https://www.gutenberg.org)
  at once. Duplicates are merged, editions are grouped per work and study guides rank below the book itself.
  Filters: title, author, genre, language and "free to read".
- **3D library** (three.js): shelves per genre on both sides of a corridor, created automatically for the genres
  you own. Tap a book and it slides out of the shelf and opens; "read now" sends it flying onto the table by the
  armchair.
- **Reading status**: read, currently reading, want to read. Wish-list and current books lie on the table.
- **Room themes**: comic (default) and classic; weather: snow, sunny, rain, clear night.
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
| `src/api/` | Catalogue clients (`openLibrary`, `dnb`, `gutenberg`) and the merging search (`search.ts`) |
| `src/library/` | Library state (`useLibrary`), categories, shelf matching, languages |
| `src/room/` | The 3D scene: layout maths, furniture, outdoor landscape, textures, themes |
| `src/components/` | React views: search, library, 3D room, book detail / opened book |
| `src/locales/` | UI texts (`de`, `en`, `fr`, `it`, `rm`) |

More background in [docs/architecture.md](docs/architecture.md).

## Conventions

- Code, identifiers and comments are in English; user-facing text lives only in `src/locales/`.
- German is the default UI language. Translations other than German are machine-made.
- CI runs type check, lint, unit tests and the single-file build on every push and pull request.
