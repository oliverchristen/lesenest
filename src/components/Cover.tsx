import { useEffect, useState } from 'react'
import { coverUrl } from '../api/openLibrary'
import { useOwnCover } from '../cover/ownCovers'
import { colorFor } from '../library/colors'
import type { Book, LibraryBook } from '../types'

interface Props {
  /** A library book shows the reader's own photo, if it has one. */
  book: Book & Pick<LibraryBook, 'ownCover'>
  size?: 'S' | 'M' | 'L'
  /** Tells whether the placeholder is shown because there is no cover. */
  onMissing?: (missing: boolean) => void
}

export function Cover({ book, size = 'M', onMissing }: Props) {
  const own = useOwnCover(book.ownCover)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const url = own ?? coverUrl(book.coverId, size) ?? book.coverImage ?? null
  const loading = own === undefined
  const missing = !loading && (!url || url === failedUrl)
  useEffect(() => onMissing?.(missing), [missing, onMissing])

  if (loading) return <div className="cover" />
  if (!url || missing) {
    return (
      <div className="cover cover-fallback" style={{ background: colorFor(book.id) }}>
        <span>{book.title}</span>
      </div>
    )
  }
  return (
    <img
      className="cover"
      src={url}
      alt=""
      loading="lazy"
      onError={() => setFailedUrl(url)}
      // Open Library answers a missing ISBN cover with a 1×1 pixel image.
      onLoad={(e) => { if (e.currentTarget.naturalWidth <= 1) setFailedUrl(url) }}
    />
  )
}
