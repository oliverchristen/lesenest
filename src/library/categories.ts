/**
 * Known shelf categories. `keywords` are matched against a book's subjects
 * (lower case, substring). Lower `priority` wins when several shelves match,
 * so a broad category like "novel" only takes what no specific shelf claims.
 */
export interface Category {
  key: string
  keywords: string[]
  priority: number
}

export const CATEGORIES: Category[] = [
  { key: 'comic', keywords: ['comic', 'graphic novel', 'manga', 'bande dessin', 'cartoon'], priority: 1 },
  { key: 'crime', keywords: ['crime', 'detective', 'mystery', 'krimi', 'kriminal', 'murder', 'police'], priority: 2 },
  { key: 'thriller', keywords: ['thriller', 'suspense', 'spy'], priority: 2 },
  { key: 'horror', keywords: ['horror', 'ghost', 'vampire'], priority: 2 },
  { key: 'fantasy', keywords: ['fantasy', 'fantastik', 'magic', 'dragon', 'wizard'], priority: 3 },
  { key: 'scienceFiction', keywords: ['science fiction', 'science-fiction', 'space', 'robot', 'dystopia'], priority: 3 },
  { key: 'adventure', keywords: ['adventure', 'abenteuer', 'pirate', 'treasure', 'voyage', 'explor'], priority: 4 },
  { key: 'romance', keywords: ['romance', 'love stor', 'liebes'], priority: 4 },
  { key: 'children', keywords: ['juvenile', 'children', 'kinder', 'jugendbuch', 'picture book', 'märchen'], priority: 5 },
  { key: 'biography', keywords: ['biography', 'autobiography', 'memoir'], priority: 5 },
  { key: 'history', keywords: ['history', 'historical', 'geschichte'], priority: 6 },
  { key: 'poetry', keywords: ['poetry', 'poems', 'gedichte', 'lyrik'], priority: 6 },
  { key: 'nonfiction', keywords: ['nonfiction', 'non-fiction', 'science', 'sachbuch', 'handbook'], priority: 7 },
  { key: 'novel', keywords: ['fiction', 'novel', 'roman', 'literature', 'stories', 'erzählende literatur', 'erzählung'], priority: 9 },
]


/** Subject used when searching a category as a genre. */
export const GENRE_SEARCH_SUBJECT: Record<string, string> = {
  crime: 'mystery',
  adventure: 'adventure',
  novel: 'fiction',
  comic: 'comics',
  fantasy: 'fantasy',
  scienceFiction: 'science fiction',
  children: 'juvenile fiction',
  nonfiction: 'nonfiction',
}

export function keywordsFor(category: string, customLabel?: string): { keywords: string[]; priority: number } {
  const known = CATEGORIES.find((c) => c.key === category)
  if (known) return { keywords: known.keywords, priority: known.priority }
  return { keywords: customLabel ? [customLabel.toLowerCase()] : [], priority: 2 }
}
