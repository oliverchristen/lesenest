import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LanguageFilter, SearchField, SearchParams } from '../api/openLibrary'
import { searchBooks } from '../api/search'
import { GENRE_SEARCH_SUBJECT } from '../library/categories'
import { shelfLabel } from '../library/labels'
import { bookLanguageLabel } from '../library/languages'
import type { Library } from '../library/useLibrary'
import type { Book } from '../types'
import { BookRow } from './BookRow'
import { Cover } from './Cover'
import { GenreIcon } from './GenreIcon'
import { Hero } from './Hero'
import { IsbnScanner } from './IsbnScanner'
import { recordTriedTwice } from '../achievements/store'
import { toIsbn13 } from '../scanner/isbn'
import type { CoverResult } from '../backend/types'
import { AUTO_SEARCH_DELAY_MS, shouldAutoSearch } from '../search/autoSearch'
import type { SuggestionsState } from '../suggestions/useSuggestions'
import { ForYou } from './ForYou'
import { applyYouthFilter, saveYouthFilter, youthFilterOn } from '../search/youthFilter'
import { searchEgg } from '../eggs/eggs'
import { Chronicle, FondueDrips } from './SearchEggs'
import { prefetchDetails } from '../api/openLibrary'

/** Results whose descriptions are fetched as soon as they are shown. */
const PREFETCH_RESULTS = 10

const FIELDS: SearchField[] = ['all', 'title', 'author', 'genre']
const LANGUAGES: LanguageFilter[] = ['ger', 'eng', 'fre', 'ita', 'roh', 'any']

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'done'; books: Book[]; otherLanguages?: number }

interface Props {
  library: Library
  onOpen: (book: Book) => void
  onAdded: (message: string) => void
  /** The AI fallback for reading covers; only with an account. */
  readCoverWithAi?: (jpegBase64: string) => Promise<CoverResult>
  /** A search to run when the page opens: a scanned ISBN or a read cover from the library. */
  initialQuery?: string | null
  /** Puts the cursor into the search field when the page opens. */
  focusSearch?: boolean
  /** The «For you» row on the start page. */
  suggestions?: SuggestionsState
  /** Opens the offer of AI suggestions; only while it is unanswered. */
  onOfferAi?: () => void
  /** Dismisses a suggestion for good, and takes that back. */
  onDismiss?: (book: Book) => void
  onUndoDismiss?: (key: string) => void
}

export function SearchView({ library, onOpen, onAdded, readCoverWithAi, initialQuery, focusSearch, suggestions, onOfferAi, onDismiss, onUndoDismiss }: Props) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState(initialQuery ?? '')
  const [field, setField] = useState<SearchField>('all')
  const [freeOnly, setFreeOnly] = useState(false)
  const [language, setLanguage] = useState<LanguageFilter>('ger')
  // A search asked for from elsewhere starts as soon as the page opens (the page is remounted for each).
  const [demoParams] = useState<SearchParams | null>(() => {
    if (!initialQuery) return null
    const isbn = toIsbn13(initialQuery)
    return isbn ? { text: isbn, field: 'isbn', freeOnly: false, language: 'any' } : { text: initialQuery, field: 'all', freeOnly: false, language: 'ger' }
  })
  const [state, setState] = useState<State>({ kind: demoParams ? 'loading' : 'idle' })
  const [lastParams, setLastParams] = useState<SearchParams | null>(demoParams)
  const abortRef = useRef<AbortController | null>(null)
  const [scanning, setScanning] = useState(false)
  // Child protection: results with adult subjects are hidden unless the reader switched this off.
  const [youthFilter, setYouthFilter] = useState(youthFilterOn)
  const changeYouthFilter = (on: boolean) => {
    saveYouthFilter(on)
    setYouthFilter(on)
  }
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusSearch) inputRef.current?.focus()
  }, [focusSearch])
  const typingTimer = useRef<number | undefined>(undefined)
  const stopTypingTimer = () => window.clearTimeout(typingTimer.current)
  useEffect(() => stopTypingTimer, [])

  const resultsRef = useRef<HTMLDivElement>(null)
  // On a phone the results start below the screen: close the keyboard and scroll them into view.
  const showResults = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    requestAnimationFrame(() => {
      const el = resultsRef.current
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) {
        el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      }
    })
  }

  /** The search for the typed text: a valid ISBN looks up that book, anything else searches the chosen field. */
  const paramsFor = (value: string, searchField = field): SearchParams => {
    const isbn = toIsbn13(value)
    return isbn ? { text: isbn, field: 'isbn', freeOnly: false, language } : { text: value, field: searchField, freeOnly, language }
  }

  /** `quiet` keeps the keyboard open and the page still, for a search that runs while the reader types. */
  const run = (params: SearchParams, quiet = false) => {
    stopTypingTimer()
    if (!params.text.trim()) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLastParams(params)
    setState({ kind: 'loading' })
    if (!quiet) showResults()
    fetchResults(params, controller)
  }

  const fetchResults = (params: SearchParams, controller: AbortController) => {
    searchBooks(params, controller.signal)
      .then(async (books) => {
        // A scanned or typed ISBN that names exactly one book opens it straight away.
        if (params.field === 'isbn' && books.length === 1) {
          if (library.has(books[0].id)) recordTriedTwice(books[0].title)
          onOpen(books[0])
        }
        // Nothing in the chosen language: check whether other languages have it.
        // Most readers open one of the first results: have their descriptions ready.
        prefetchDetails(books.slice(0, PREFETCH_RESULTS))
        if (books.length === 0 && params.language !== 'any') {
          const others = await searchBooks({ ...params, language: 'any' }, controller.signal)
          setState({ kind: 'done', books, otherLanguages: others.length })
        } else {
          setState({ kind: 'done', books })
        }
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') setState({ kind: 'error' })
      })
  }

  useEffect(() => {
    if (!demoParams) return
    const controller = new AbortController()
    abortRef.current = controller
    fetchResults(demoParams, controller)
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoParams])

  // A filter change re-runs the last search.
  const changeFreeOnly = (value: boolean) => {
    setFreeOnly(value)
    if (lastParams) run({ ...lastParams, freeOnly: value })
  }
  const changeLanguage = (value: LanguageFilter) => {
    setLanguage(value)
    if (lastParams) run({ ...lastParams, language: value })
  }

  // With searching while typing, a field chosen after typing applies to the text at once.
  const changeField = (value: SearchField) => {
    setField(value)
    if (lastParams && lastParams.field !== 'isbn' && shouldAutoSearch(text)) run(paramsFor(text, value), true)
  }

  const reset = () => {
    stopTypingTimer()
    abortRef.current?.abort()
    setText('')
    setField('all')
    setFreeOnly(false)
    setLastParams(null)
    setState({ kind: 'idle' })
  }

  const searchGenre = (category: string) => {
    setField('genre')
    setText(t(`categories.${category}`))
    run({ text: GENRE_SEARCH_SUBJECT[category], field: 'genre', freeOnly, language })
  }

  const egg = lastParams && lastParams.field !== 'isbn' ? searchEgg(lastParams.text) : null

  const add = (book: Book) => {
    const shelf = library.addBook(book)
    onAdded(shelf ? t('book.addedToShelf', { shelf: shelfLabel(shelf, t) }) : t('book.addedUnsorted'))
  }

  return (
    <section className="search">
      <Hero compact={state.kind !== 'idle'}>
      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault()
          run(paramsFor(text))
        }}
      >
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          value={text}
          onChange={(e) => {
            const value = e.target.value
            setText(value)
            // Clearing the field (also with its ✕) goes back to the start.
            if (!value) return reset()
            // A short pause in typing starts the search; Enter still starts it at once.
            stopTypingTimer()
            if (shouldAutoSearch(value)) {
              typingTimer.current = window.setTimeout(() => run(paramsFor(value), true), AUTO_SEARCH_DELAY_MS)
            }
          }}
          placeholder={t('search.placeholder')}
          aria-label={t('search.placeholder')}
        />
        <button type="button" className="scan-button" onClick={() => setScanning(true)} aria-label={t('scanner.open')} title={t('scanner.open')}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
            <path d="M7 8v8M10 8v8M13 8v8M17 8v8" />
          </svg>
        </button>
        <button type="submit" className="primary search-submit">{t('search.button')}</button>
      </form>
      {scanning && (
        <IsbnScanner
          onClose={() => setScanning(false)}
          onFound={(isbn) => {
            setScanning(false)
            setText(isbn)
            run({ text: isbn, field: 'isbn', freeOnly: false, language })
          }}
          readCoverWithAi={readCoverWithAi}
          hasResults={async (query) => (await searchBooks({ text: query, field: 'all', freeOnly: false, language: 'any' })).length > 0}
          onCover={(query) => {
            setScanning(false)
            setText(query)
            setField('all')
            run({ text: query, field: 'all', freeOnly: false, language })
          }}
        />
      )}

      <div className="chips" role="group">
        {FIELDS.map((f) => (
          <button key={f} type="button" className={`chip ${field === f ? 'active' : ''}`} aria-pressed={field === f} onClick={() => changeField(f)}>
            {t(`search.field.${f}`)}
          </button>
        ))}
        <button type="button" className={`chip chip-free ${freeOnly ? 'active' : ''}`} aria-pressed={freeOnly} onClick={() => changeFreeOnly(!freeOnly)}>
          {t('search.free')}
        </button>
        <label className={`chip chip-select ${language !== 'ger' ? 'active' : ''}`} title={t('search.bookLanguage')}>
          <span className="sr-only">{t('search.bookLanguage')}</span>
          <select value={language} onChange={(e) => changeLanguage(e.target.value as LanguageFilter)}>
            {LANGUAGES.map((l) => <option key={l} value={l}>{t(`languages.${l}`)}</option>)}
          </select>
        </label>
      </div>
      </Hero>

      <div ref={resultsRef} className="results-anchor" />
      {state.kind === 'idle' && (
        <div className="start">
          {suggestions && <ForYou suggestions={suggestions} library={library} onOpen={onOpen} onAdd={add} onOfferAi={onOfferAi} onDismiss={onDismiss} onUndoDismiss={onUndoDismiss} />}
          <section className="genres">
            <h2>{t('search.genres')}</h2>
            <div className="genre-tiles">
              {Object.keys(GENRE_SEARCH_SUBJECT).map((c) => (
                <button key={c} type="button" className={`genre-tile genre-${c}`} onClick={() => searchGenre(c)}>
                  <GenreIcon category={c} />
                  <span>{t(`categories.${c}`)}</span>
                </button>
              ))}
            </div>
          </section>
          <BookRow title={t('start.reading')} books={library.books.filter((b) => b.status === 'reading')} onOpen={onOpen} />
          <BookRow title={t('start.wantToRead')} books={library.books.filter((b) => b.status === 'wantToRead')} onOpen={onOpen} />
        </div>
      )}
      {state.kind === 'loading' && <p className="status-line">{t('search.loading')}</p>}
      {/* Hidden surprises for a few search words; they show even when the catalogues are out of reach. */}
      {egg && state.kind !== 'loading' && state.kind !== 'idle' && (egg === 'lesenest' ? <Chronicle /> : <FondueDrips key={lastParams?.text} />)}
      {state.kind === 'error' && (
        <div className="result-head">
          <p className="status-line error">{t('search.error')}</p>
          <button type="button" className="chip" onClick={reset}>← {t('search.reset')}</button>
        </div>
      )}
      {state.kind === 'done' && (() => {
        const { books, hidden } = applyYouthFilter(state.books, youthFilter)
        return (
        <>
          <div className="result-head">
            <p className="status-line">{books.length ? t('search.resultCount', { count: books.length }) : t('search.empty')}</p>
            <button type="button" className="chip" onClick={reset}>← {t('search.reset')}</button>
          </div>
          {state.otherLanguages ? (
            <div className="other-languages">
              <p>{t('search.otherLanguages', { count: state.otherLanguages, language: t(`languages.${language}`) })}</p>
              <button type="button" className="primary" onClick={() => changeLanguage('any')}>{t('search.showAllLanguages')}</button>
            </div>
          ) : null}
          {hidden > 0 && (
            <p className="muted youth-filter-note">
              {t('search.youthFilter.hidden', { count: hidden })}{' '}
              <button type="button" className="link" onClick={() => changeYouthFilter(false)}>{t('search.youthFilter.show')}</button>
            </p>
          )}
          {!youthFilter && (
            <p className="muted youth-filter-note">
              {t('search.youthFilter.off')}{' '}
              <button type="button" className="link" onClick={() => changeYouthFilter(true)}>{t('search.youthFilter.switchOn')}</button>
            </p>
          )}
          <ul className="results">
            {books.map((book) => {
              const inLibrary = library.has(book.id)
              const languageLabel = bookLanguageLabel(book.language, book.languages, i18n.language)
              return (
                <li key={book.id} className="result">
                  <button type="button" className="result-open" onClick={() => onOpen(book)}>
                    <Cover book={book} />
                    <span className="result-text">
                      <strong>{book.title}</strong>
                      <span>{book.authors.join(', ') || t('book.unknownAuthor')}</span>
                      <span className="result-meta">
                        {book.year && <span className="muted">{book.year}</span>}
                        {languageLabel && <span className="lang-badge">{languageLabel}</span>}
                        {book.freeToRead && <span className="badge">{t('book.free')}</span>}
                      </span>
                    </span>
                  </button>
                  <button type="button" className="result-add" disabled={inLibrary} onClick={() => add(book)}>
                    {inLibrary ? `✓ ${t('book.inLibrary')}` : `+ ${t('book.add')}`}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
        )
      })()}
    </section>
  )
}
