# Architecture

Lesenest is a static single-page app (React 19, TypeScript, Vite). There is no backend yet; all catalogue calls
go straight from the browser to public APIs that allow cross-origin requests.

## Search

`src/api/search.ts` queries three catalogues in parallel and tolerates any of them failing:

| Source | Used for | Notes |
| --- | --- | --- |
| Open Library | General search, covers, descriptions | Picks the edition in the chosen language |
| DNB (SRU, MARC21-XML) | German books Open Library misses | No covers or blurbs; editions are grouped per work, audiobooks and study material dropped |
| Project Gutenberg (OPDS) | Free public-domain books | Read link points to the Gutenberg HTML edition |

Results are scored by how well title or author match, plus a popularity signal per source (Open Library's
rank, number of DNB editions), then merged by normalised title + author surname or ISBN.

## Library state

`src/library/useLibrary.ts` keeps books and shelves in `localStorage` (`my-library/v1`, schema `version: 2`).
Shelves marked `auto` are created for a genre when the first book of that genre arrives and removed when they
run empty. Books moved by hand are `pinned` and never re-sorted automatically.

## 3D room

`src/room/layout.ts` is pure maths and unit-tested: it turns shelves and books into positions. `LibraryScene`
renders them with three.js, animates books between positions, and handles walking, picking and presenting a
book. `themes.ts` swaps materials between the comic (toon shading with outlines) and classic looks.

## Planned

- Accounts and cloud storage (see the concept doc), with search moved to a server-side function so API keys
  stay off the client.
