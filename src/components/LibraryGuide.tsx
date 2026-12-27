import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuideStep } from '../onboarding/guide'
import { DECOR, readingCandidates } from '../onboarding/guide'
import type { Book, LibraryBook } from '../types'
import { Cover } from './Cover'

interface Actions {
  onScan: () => void
  onSearch: () => void
  onAdd: (book: Book) => void
}

const ScanIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
    <path d="M7 8v8M10 8v8M13 8v8M17 8v8" />
  </svg>
)

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </svg>
)

/** Books to tap: a cover each, adding (or choosing) the book with one tap. */
function CoverPicks({ books, onPick, label, onDismiss }: { books: Book[]; onPick: (book: Book) => void; label: (book: Book) => string; onDismiss?: (book: Book) => void }) {
  const { t } = useTranslation()
  return (
    <div className="guide-picks">
      {books.map((book) => (
        <div key={book.id} className="guide-pick-item">
          <button type="button" className="guide-pick" onClick={() => onPick(book)} aria-label={label(book)} title={label(book)}>
            <Cover book={book} size="M" />
            <span>{book.title}</span>
          </button>
          {onDismiss && (
            <button type="button" className="for-you-dismiss" onClick={() => onDismiss(book)} aria-label={t('forYou.dismiss', { title: book.title })} title={t('forYou.dismissShort')}>×</button>
          )}
        </div>
      ))}
    </div>
  )
}

interface GuideProps extends Actions {
  step: GuideStep
  /** Looking up a scanned book. */
  busy: boolean
  books: LibraryBook[]
  /** Classics for the first book, the reader's suggestions later. */
  suggestions: Book[]
  /** The current suggestion, leaning in the empty shelf in the room. */
  suggestion: Book | null
  inRoom: boolean
  onMore: () => void
  onOpen: (book: Book) => void
  onStartReading: (book: LibraryBook) => void
  /** Dismisses a suggestion for good; the next one takes its place. */
  onDismissSuggestion: (book: Book) => void
  onShowForYou: () => void
  onShowDecor: (index: number) => void
  onDismiss: () => void
}

/** The guide's card: one step at a time, from the first book to the occasional nudge. */
export function LibraryGuide(props: GuideProps) {
  const { t } = useTranslation()
  const { step, busy } = props

  if (step.kind === 'first') {
    return (
      <div className="guide-card guide-first" role="region" aria-labelledby="guide-title">
        <button type="button" className="close guide-close" onClick={props.onDismiss} aria-label={t('guide.later')} title={t('guide.later')}>×</button>
        <h2 id="guide-title">{t('guide.first.title')}</h2>
        <p>{t('guide.first.text')}</p>
        <div className="guide-actions">
          <button type="button" className="primary guide-scan" onClick={props.onScan} disabled={busy}><ScanIcon /> {t('guide.scan')}</button>
          <button type="button" onClick={props.onSearch}><SearchIcon /> {t('guide.search')}</button>
        </div>
        {busy && <p className="muted" role="status">{t('guide.looking')}</p>}
        {props.suggestions.length > 0 && (
          <>
            <p className="guide-small">{t('guide.classics')}</p>
            <CoverPicks books={props.suggestions.slice(0, 3)} onPick={props.onAdd} onDismiss={props.onDismissSuggestion} label={(b) => t('guide.addTitle', { title: b.title })} />
          </>
        )}
      </div>
    )
  }

  if (step.kind === 'taste') {
    return (
      <div className="guide-card guide-bar" role="region" aria-label={t('guide.progressLabel')}>
        <div className="guide-progress" aria-hidden="true">
          {Array.from({ length: step.goal }, (_, i) => <span key={i} className={i < step.count ? 'done' : ''} />)}
        </div>
        <p>{t('guide.taste', { count: step.count, goal: step.goal })}</p>
        <button type="button" className="primary" onClick={props.onMore} disabled={busy}>+ {t('guide.addBook')}</button>
      </div>
    )
  }

  if (step.kind === 'unlocked') {
    return (
      <div className="guide-card guide-celebrate" role="status">
        <span className="guide-badge" aria-hidden="true">✨</span>
        <h2>{t('guide.unlocked.title')}</h2>
        <p>{t('guide.unlocked.text')}</p>
        <div className="guide-actions">
          <button type="button" className="primary" onClick={props.onShowForYou}>{t('guide.unlocked.show')}</button>
          <button type="button" onClick={props.onDismiss}>{t('guide.later')}</button>
        </div>
      </div>
    )
  }

  if (step.kind === 'milestone') {
    const index = DECOR.indexOf(step.decor)
    return (
      <div className="guide-card guide-celebrate" role="status">
        <span className="guide-badge" aria-hidden="true">🎉</span>
        <h2>{t('guide.milestone.title', { count: step.at })}</h2>
        <p>{t(`guide.milestone.${step.decor}`)}</p>
        <div className="guide-actions">
          {props.inRoom && <button type="button" className="primary" onClick={() => { props.onShowDecor(index); props.onDismiss() }}>{t('guide.milestone.show')}</button>}
          <button type="button" className={props.inRoom ? '' : 'primary'} onClick={props.onDismiss}>{t('guide.ok')}</button>
        </div>
      </div>
    )
  }

  if (step.nudge === 'reading') {
    return (
      <div className="guide-card" role="region" aria-labelledby="guide-title">
        <button type="button" className="close guide-close" onClick={props.onDismiss} aria-label={t('guide.later')} title={t('guide.later')}>×</button>
        <h2 id="guide-title">{t('guide.reading.title')}</h2>
        <p>{t('guide.reading.text')}</p>
        <CoverPicks books={readingCandidates(props.books).slice(0, 8)} onPick={(b) => props.onStartReading(b as LibraryBook)} label={(b) => t('guide.reading.pick', { title: b.title })} />
        <div className="guide-actions">
          <button type="button" onClick={props.onMore}>{t('guide.reading.other')}</button>
          <button type="button" className="link" onClick={props.onDismiss}>{t('guide.reading.none')}</button>
        </div>
      </div>
    )
  }

  const book = props.suggestion
  if (!book) return null
  return (
    <div className="guide-card guide-suggestion" role="region" aria-labelledby="guide-title">
      <button type="button" className="close guide-close" onClick={props.onDismiss} aria-label={t('guide.later')} title={t('guide.later')}>×</button>
      <button type="button" className="guide-suggestion-cover" onClick={() => props.onOpen(book)} tabIndex={-1} aria-hidden="true"><Cover book={book} size="M" /></button>
      <div>
        <h2 id="guide-title">{t('guide.suggestion.title')}</h2>
        <p>{t(props.inRoom ? 'guide.suggestion.inRoom' : 'guide.suggestion.text', { title: book.title, author: book.authors[0] ?? t('book.unknownAuthor') })}</p>
        <div className="guide-actions">
          <button type="button" className="primary" onClick={() => props.onOpen(book)}>{t('guide.suggestion.open')}</button>
          <button type="button" onClick={() => props.onDismissSuggestion(book)}>{t('forYou.dismissShort')}</button>
        </div>
      </div>
    </div>
  )
}

interface SheetProps extends Actions {
  suggestions: Book[]
  /** True below the taste goal: the suggestions are classics, not personal yet. */
  classics: boolean
  /** Dismisses a suggestion for good; the next one takes its place. */
  onDismissSuggestion: (book: Book) => void
  /** Opens the Goodreads import. */
  onImport: () => void
  onClose: () => void
}

/** Three ways to the next book, opened from the empty shelf or the guide. */
export function AddBookSheet({ suggestions, classics, onScan, onSearch, onAdd, onDismissSuggestion, onImport, onClose }: SheetProps) {
  const { t } = useTranslation()
  const [showSuggestions, setShowSuggestions] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => titleRef.current?.focus(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="detail add-sheet" role="dialog" aria-modal="true" aria-labelledby="add-sheet-title">
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')} title={t('book.close')}>×</button>
        <h2 id="add-sheet-title" ref={titleRef} tabIndex={-1}>{t('guide.sheet.title')}</h2>
        <div className="add-ways">
          <button type="button" className="add-way primary" onClick={onScan}>
            <ScanIcon />
            <strong>{t('guide.scan')}</strong>
            <span>{t('guide.sheet.scanHint')}</span>
          </button>
          <button type="button" className="add-way" onClick={onSearch}>
            <SearchIcon />
            <strong>{t('guide.search')}</strong>
            <span>{t('guide.sheet.searchHint')}</span>
          </button>
          <button type="button" className={`add-way ${showSuggestions ? 'active' : ''}`} aria-expanded={showSuggestions} onClick={() => setShowSuggestions((s) => !s)} disabled={!suggestions.length}>
            <span className="add-way-icon" aria-hidden="true">✨</span>
            <strong>{t('guide.suggestions')}</strong>
            <span>{t(classics ? 'guide.sheet.classicsHint' : 'guide.sheet.suggestionsHint')}</span>
          </button>
        </div>
        {showSuggestions && (
          <CoverPicks books={suggestions.slice(0, 9)} onPick={onAdd} onDismiss={onDismissSuggestion} label={(b) => t('guide.addTitle', { title: b.title })} />
        )}
        <button type="button" className="import-way" onClick={onImport}>
          <span aria-hidden="true">📚</span> {t('import.open')}
        </button>
      </div>
    </div>
  )
}
