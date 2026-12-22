import { useMemo, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { languageCode, languageName } from '../library/languages'
import { fitTitle, spineLook, type Measure } from '../library/spineLook'
import type { LibraryBook } from '../types'

/** Matches `.spine-title` in index.css. */
const FONT = 'Georgia, "Times New Roman", serif'
/** Head and foot of the spine (ornament, language) and the edges beside the title; match `.spine` in index.css. */
const ENDS = 74
const EDGES = 12
/** The gold frame takes its own space beside the title. */
const FRAME_EDGES = 20

let context: CanvasRenderingContext2D | null | undefined
const measure: Measure = (text, fontSize) => {
  if (context === undefined) context = document.createElement('canvas').getContext('2d')
  if (!context) return text.length * fontSize * 0.6
  context.font = `700 ${fontSize}px ${FONT}`
  return context.measureText(text).width
}

interface Props {
  book: LibraryBook
  /** State classes such as `faded` or `taken`. */
  className: string
  onOpen: (book: LibraryBook, spine: HTMLElement) => void
  onAnimationEnd?: () => void
}

/** A book on the flat shelves, seen from its spine: as thick as its page count, with the whole title where it fits. */
export function Spine({ book, className, onOpen, onAnimationEnd }: Props) {
  const { t, i18n } = useTranslation()
  const { id, pages, title } = book
  const surname = book.authors[0]?.trim().split(/\s+/).pop()
  const look = useMemo(() => spineLook({ id, pages }), [id, pages])
  const text = useMemo(() => {
    const length = look.height - ENDS
    const hasAuthor = Boolean(surname) && measure(surname!, 11) <= length
    return fitTitle(title, length, look.width - (look.binding === 'frame' ? FRAME_EDGES : EDGES), measure, hasAuthor)
  }, [title, surname, look])

  return (
    <button
      type="button"
      data-book={id}
      className={`spine spine-${look.binding} ${className}`}
      style={{ '--cloth': look.cloth, height: `${look.height}px`, width: `${look.width}px` } as CSSProperties}
      onClick={(e) => onOpen(book, e.currentTarget)}
      onAnimationEnd={onAnimationEnd}
      title={`${title} – ${book.authors.join(', ')}${book.language ? ` (${languageName(book.language, i18n.language)})` : ''}`}
    >
      <span className="spine-title" style={{ fontSize: `${text.fontSize}px` }}>
        {/* The spaces keep the words apart for screen readers. */}
        {text.lines.map((line, i) => <span key={i} className="spine-line">{line} </span>)}
        {text.author && <span className="spine-line spine-author">{surname}</span>}
      </span>
      {book.language && <span className="spine-lang">{languageCode(book.language)}</span>}
      {book.status !== 'none' && <span className={`ribbon status-${book.status}`} role="img" aria-label={t(`status.${book.status}`)} />}
    </button>
  )
}
