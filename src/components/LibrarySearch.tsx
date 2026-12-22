import { useId, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { LibraryBook } from '../types'
import { Cover } from './Cover'

interface Props {
  query: string
  onQuery: (query: string) => void
  /** Matching books, best first. */
  matches: LibraryBook[]
  /** The sign on the shelf a book stands on. */
  shelfOf: (book: LibraryBook) => string
  onPick: (book: LibraryBook) => void
  /** Looks for the query in the catalogues instead, for a book the reader does not own. */
  onCatalogue: (query: string) => void
  autoFocus?: boolean
}

/** Finds a book among the reader's own; the search for new books is on the discover page. */
export function LibrarySearch({ query, onQuery, matches, shelfOf, onPick, onCatalogue, autoFocus }: Props) {
  const { t } = useTranslation()
  const listId = useId()
  const [focused, setFocused] = useState(false)
  const [active, setActive] = useState(0)
  const searching = query.trim() !== ''
  const open = focused && searching
  const current = matches[active]

  const change = (value: string) => {
    setActive(0)
    onQuery(value)
  }

  const move = (index: number) => {
    setActive(index)
    document.getElementById(`${listId}-${index}`)?.scrollIntoView?.({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape' && query) {
      e.preventDefault()
      change('')
    } else if (e.key === 'Enter' && current) {
      e.preventDefault()
      e.currentTarget.blur()
      onPick(current)
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && matches.length) {
      e.preventDefault()
      move((active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
    }
  }

  return (
    // The list stays open while the focus moves inside, and closes when it leaves.
    <div
      className="library-search"
      role="search"
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" />
      </svg>
      <input
        type="text"
        role="combobox"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={autoFocus}
        value={query}
        placeholder={t('library.search.placeholder')}
        aria-label={t('library.search.label')}
        aria-expanded={open && matches.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && current ? `${listId}-${active}` : undefined}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {query && (
        <button type="button" className="library-search-clear" aria-label={t('library.search.clear')} onMouseDown={(e) => e.preventDefault()} onClick={() => change('')}>×</button>
      )}
      {open && (
        <div className="library-search-results">
          <p className="sr-only" role="status">{t('search.resultCount', { count: matches.length })}</p>
          {matches.length > 0 ? (
            <ul id={listId} role="listbox" aria-label={t('library.search.label')}>
              {matches.map((book, i) => (
                <li
                  key={book.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // Keeps the focus in the field, so the list is still there for the click.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
                    onPick(book)
                  }}
                >
                  <Cover book={book} size="S" />
                  <span className="library-search-text">
                    <strong>{book.title}</strong>
                    <span className="muted small">{book.authors[0] ?? t('book.unknownAuthor')} · {shelfOf(book)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="library-search-empty">
              <p>{t('library.search.empty')}</p>
              <button type="button" onClick={() => onCatalogue(query.trim())}>{t('library.search.catalogue')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
