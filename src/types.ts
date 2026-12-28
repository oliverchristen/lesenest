export type ReadingStatus = 'none' | 'read' | 'reading' | 'wantToRead'

export interface Book {
  id: string
  title: string
  authors: string[]
  year?: number
  isbn?: string
  coverId?: number
  subjects: string[]
  /** Language of the shown edition (MARC code, e.g. 'ger'). */
  language?: string
  /** All languages the work exists in. */
  languages: string[]
  pages?: number
  /** Edition shown (e.g. the German one), if the search picked one. */
  editionId?: string
  freeToRead: boolean
  archiveId?: string
  /** Cover image URL, for sources without Open Library cover ids. */
  coverImage?: string
  /** Where the book can be read for free, if not on archive.org. */
  readLink?: string
  /** Catalogue the book was found in; missing means Open Library. */
  source?: 'openlibrary' | 'dnb' | 'helveticat' | 'gutenberg'
  /** Series the book belongs to, as recorded by the catalogue. */
  series?: { name: string; volume?: number }
}

export interface LibraryBook extends Book {
  shelfId: string | null
  status: ReadingStatus
  /** Placed by hand: automatic re-sorting leaves it where it is. */
  pinned: boolean
  addedAt: string
  /** The reader's own rating, 1 to 5 stars. */
  rating?: number
  /** Day the reader finished the book (YYYY-MM-DD), e.g. from a Goodreads import. */
  readAt?: string
  /** Id of the reader's own photo of the cover (src/cover/ownCovers.ts). */
  ownCover?: string
}

export interface Shelf {
  id: string
  /** Key of a known category, or 'custom'. */
  category: string
  customLabel?: string
  /** Created automatically for a genre; removed again when it becomes empty. */
  auto?: boolean
}
