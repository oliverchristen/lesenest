import { useState } from 'react'
import { coverUrl } from '../api/openLibrary'
import { colorFor } from '../library/colors'
import type { Book } from '../types'

export function Cover({ book, size = 'M' }: { book: Book; size?: 'S' | 'M' | 'L' }) {
  const [failed, setFailed] = useState(false)
  const url = coverUrl(book.coverId, size) ?? book.coverImage ?? null
  if (!url || failed) {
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
      onError={() => setFailed(true)}
      // Open Library answers a missing ISBN cover with a 1×1 pixel image.
      onLoad={(e) => { if (e.currentTarget.naturalWidth <= 1) setFailed(true) }}
    />
  )
}
