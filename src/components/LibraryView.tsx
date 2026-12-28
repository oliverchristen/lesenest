import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { searchBooks } from '../api/search'
import type { CoverResult } from '../backend/types'
import { CATEGORIES } from '../library/categories'
import { shelfLabel } from '../library/labels'
import { searchLibrary } from '../library/searchLibrary'
import { useArrivals } from '../library/useArrivals'
import type { Library } from '../library/useLibrary'
import { TASTE_GOAL, decorLevel, dismissStep, guideStep, loadGuideMemory, saveGuideMemory, type GuideMemory, type GuideStep } from '../onboarding/guide'
import { today, type SuggestionsState } from '../suggestions/useSuggestions'
import type { Book, LibraryBook, ReadingStatus, Shelf } from '../types'
import { backendConfigured } from '../backend'
import { IsbnScanner } from './IsbnScanner'
import { AddBookSheet, LibraryGuide } from './LibraryGuide'
import { LibrarySearch } from './LibrarySearch'
import { GoodreadsImport } from './GoodreadsImport'
import { LibraryRoom, type RoomWalk } from './LibraryRoom'
import { finishEntry, useEntryPending } from '../onboarding/entryGate'
import { declineInstall, loadInstallMemory, offerInstall, promptInstall, saveInstallMemory, useInstallWay, type InstallMemory } from '../pwa/install'
import { InstallCard } from './InstallCard'
import { BookDetail } from './BookDetail'
import type { SimilarAccess } from './SimilarBooks'
import { FlyingBook } from './FlyingBook'
import { Spine } from './Spine'
import { DARK_MODE, useMediaQuery } from '../ui/useMediaQuery'
import { BadgeCard, BadgesDialog } from './Badges'
import { boardBadges } from '../achievements/board'
import { celebrate, recordTriedTwice, useAchievements } from '../achievements/store'
import { BADGES } from '../achievements/badges'
import { prefetchDetails } from '../api/openLibrary'
import type { LibraryMode } from '../navigation/routes'

const FILTERS: (ReadingStatus | 'all')[] = ['all', 'reading', 'wantToRead', 'read']

interface Props {
  library: Library
  /** The 3D room or the flat shelves; each has its own address. */
  mode: LibraryMode
  onMode: (mode: LibraryMode) => void
  onOpen: (book: Book) => void
  /** Leaves the library through the door of the 3D room. */
  onLeave: () => void
  /** «For you»: classics while the library is small, the reader's own suggestions later. */
  suggestions: SuggestionsState
  /** Dismisses a suggestion for good; the next one takes its place. */
  onDismissSuggestion: (book: Book) => void
  /** For the row of similar books in the details. */
  similar: SimilarAccess
  /** Tells the reader where a new book went. */
  onAdded: (message: string) => void
  /** Opens the search, with a query to run or with the cursor in the empty field. */
  onSearch: (query?: string) => void
  /** Shows the «For you» row on the discover page. */
  onShowForYou: () => void
  /** The AI fallback for reading covers; only with an account. */
  readCoverWithAi?: (jpegBase64: string) => Promise<CoverResult>
  /** The welcome tour is open: no offer to install appears behind it. */
  introOpen?: boolean
}

export function LibraryView({ library, mode, onMode, onOpen, onLeave, suggestions, onDismissSuggestion, similar, onAdded, onSearch, onShowForYou, readCoverWithAi, introOpen = false }: Props) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<ReadingStatus | 'all'>('all')
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  // Unless the address asks for the list, the library opens in the 3D room, on weak devices at the low level
  // remembered from earlier visits. Only when it is still too slow there does it hand over to the flat shelves.
  const [roomUnavailable, setRoomUnavailable] = useState(false)
  /** Why the room handed over to the flat shelves during this visit, if it did. */
  const [tooSlow, setTooSlow] = useState<'slow' | 'lost' | null>(null)
  const dark = useMediaQuery(DARK_MODE)
  const inRoom = mode === 'room' && !roomUnavailable
  // Flat shelves have no way in to wait for.
  useEffect(() => {
    if (!inRoom) finishEntry()
  }, [inRoom])

  // ---------- guide ----------
  const count = library.books.length
  const [memory, setMemory] = useState<GuideMemory>(() => loadGuideMemory(count))
  const remember = (next: GuideMemory) => {
    setMemory(next)
    saveGuideMemory(next)
  }
  const fresh = useMemo(() => suggestions.items.map((s) => s.book).filter((b) => !library.has(b.id)), [suggestions.items, library])
  // Once the taste is known, one personal suggestion leans in the empty shelf.
  const suggestion = count >= TASTE_GOAL && suggestions.kind !== 'classics' ? fresh[0] ?? null : null
  const [day] = useState(today)
  // After the reader put a note away, no nudge follows in the same visit: one thing at a time.
  const [calm, setCalm] = useState(false)
  const step = guideStep(library.books, calm ? { ...memory, nudgeRest: day } : memory, day, Boolean(suggestion))
  const dismiss = (shown: GuideStep) => {
    setCalm(true)
    remember(dismissStep(memory, shown, day))
  }
  const entering = useEntryPending()
  // Books that show up while the app starts were not just added by the reader: they stay put.
  const arrivals = useArrivals(library.books, library.key, entering || library.syncStatus === 'loading')

  // ---------- home screen ----------
  // On a phone, once the library has a few books, Lesenest offers itself for the home screen. It takes the
  // place of a nudge, never of the guide's own steps, and like them it stays away once a note was put away.
  const installWay = useInstallWay()
  const [installMemory, setInstallMemory] = useState<InstallMemory>(loadInstallMemory)
  const rememberInstall = (next: InstallMemory) => {
    setInstallMemory(next)
    saveInstallMemory(next)
  }
  const showInstall = installWay !== null && !calm && !entering && !introOpen && (step === null || step.kind === 'nudge') && offerInstall(count, installMemory, day, installWay)
  const laterInstall = () => {
    setCalm(true)
    rememberInstall(declineInstall(installMemory, day))
  }
  const install = async () => {
    if (installWay === 'ios') {
      setCalm(true)
      rememberInstall({ ...installMemory, installed: true })
      return
    }
    if (installWay === 'shortcut') {
      setCalm(true)
      rememberInstall({ ...installMemory, shortcut: true })
      return
    }
    const outcome = await promptInstall()
    if (outcome === 'accepted') {
      setCalm(true)
      rememberInstall({ ...installMemory, installed: true })
    } else if (outcome === 'dismissed') laterInstall()
  }
  // An empty library starts in front of the empty shelf that waits for the first book.
  const [walkTo, setWalkTo] = useState<RoomWalk | null>(() => (count === 0 ? { to: 'invite' } : null))

  // ---------- badges ----------
  const achievements = useAchievements(library.books)
  const [badgesOpen, setBadgesOpen] = useState(false)
  const board = useMemo(() => boardBadges(achievements.earned, t), [achievements.earned, t])

  // ---------- adding books ----------
  const [sheetOpen, setSheetOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)

  const add = useCallback((book: Book) => {
    const shelf = library.addBook(book)
    setSheetOpen(false)
    onAdded(shelf ? t('book.addedToShelf', { shelf: shelfLabel(shelf, t) }) : t('book.addedUnsorted'))
  }, [library, onAdded, t])

  const search = (query?: string) => {
    setSheetOpen(false)
    setScanning(false)
    onSearch(query)
  }

  const scan = () => {
    setSheetOpen(false)
    setScanning(true)
  }

  // A scanned book that the catalogues know goes straight onto the shelf; anything unclear goes to the search.
  const lookUpIsbn = async (isbn: string) => {
    setScanning(false)
    setLookingUp(true)
    try {
      const found = await searchBooks({ text: isbn, field: 'isbn', freeOnly: false, language: 'any' })
      const book = found.find((b) => b.isbn === isbn) ?? (found.length === 1 ? found[0] : null)
      if (book && !library.has(book.id)) add(book)
      else if (book) {
        recordTriedTwice(book.title)
        onOpen(book)
      }
      else search(isbn)
    } catch {
      search(isbn)
    } finally {
      setLookingUp(false)
    }
  }

  const pending = achievements.pending
  const guide = pending ? (
    <BadgeCard
      id={pending}
      reason={achievements.state.reasons[pending]}
      inRoom={inRoom}
      onShow={() => {
        celebrate(pending)
        if (inRoom) setWalkTo({ to: 'reward', id: pending })
        else setBadgesOpen(true)
      }}
      onDismiss={() => celebrate(pending)}
    />
  ) : showInstall && installWay ? (
    <InstallCard way={installWay} onInstall={() => void install()} onLater={laterInstall} />
  ) : step && (
    <LibraryGuide
      step={step}
      busy={lookingUp}
      books={library.books}
      suggestions={fresh}
      suggestion={suggestion}
      inRoom={inRoom}
      onScan={scan}
      onSearch={() => search()}
      onAdd={add}
      onMore={() => setSheetOpen(true)}
      onOpen={onOpen}
      onDismissSuggestion={onDismissSuggestion}
      onStartReading={(book) => {
        library.setStatus(book.id, 'reading')
        dismiss(step)
      }}
      onShowForYou={() => {
        dismiss(step)
        onShowForYou()
      }}
      onShowDecor={(index) => setWalkTo({ to: 'decor', index })}
      onDismiss={() => dismiss(step)}
    />
  )

  // ---------- opening a book on the flat shelves ----------
  // Like in the 3D room, the book leaves its gap on the shelf, comes to the reader and opens as a book.
  // Plain CSS transforms instead of WebGL, so the shelves stay the light way for weak devices.
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [taking, setTaking] = useState<{ book: LibraryBook; from: DOMRect } | null>(null)
  const [openedId, setOpenedId] = useState<string | null>(null)
  const [returning, setReturning] = useState<string | null>(null)
  const opened = openedId ? library.books.find((b) => b.id === openedId) : undefined
  const takeOut = (book: LibraryBook, spine: HTMLElement) => {
    if (taking || openedId) return
    prefetchDetails([book])
    setReturning(null)
    if (reducedMotion) setOpenedId(book.id)
    else setTaking({ book, from: spine.getBoundingClientRect() })
  }
  const putBack = () => {
    if (!openedId) return
    if (!reducedMotion) setReturning(openedId)
    setOpenedId(null)
  }
  const readOpened = (id: string, url: string) => {
    library.setStatus(id, 'reading')
    // With 'noopener' window.open always returns null, so the opener is cut by hand instead.
    const tab = window.open(url, '_blank')
    if (tab) tab.opener = null
    putBack()
  }
  const out = new Set([taking?.book.id, openedId].filter((id): id is string => Boolean(id)))
  const shelfProps = { onOpen: takeOut, arriving: arrivals.ids, out, returning, onReturned: () => setReturning(null) }

  // ---------- searching the reader's own books ----------
  // The search looks through the whole library, whatever status is chosen.
  const [query, setQuery] = useState('')
  const matches = useMemo(() => searchLibrary(library.books, query), [library.books, query])
  const found = useMemo(() => (query.trim() ? new Set(matches.map((b) => b.id)) : null), [matches, query])
  const pick = (book: LibraryBook) => {
    setQuery('')
    if (inRoom) {
      setWalkTo({ to: 'book', id: book.id })
      return
    }
    const spine = document.querySelector<HTMLElement>(`.spine[data-book="${CSS.escape(book.id)}"]`)
    if (!spine) return
    spine.scrollIntoView({ block: 'center', inline: 'center' })
    takeOut(book, spine)
  }
  // Back in the room later, the book found last must not come out again. The browser's back button
  // switches views too, so this follows the view and not the button.
  if (mode === 'list' && walkTo?.to === 'book') setWalkTo(null)
  const searchField = (onPicked?: () => void) => (
    <LibrarySearch
      query={query}
      onQuery={setQuery}
      matches={matches}
      shelfOf={(book) => {
        const shelf = library.shelves.find((s) => s.id === book.shelfId)
        return shelf ? shelfLabel(shelf, t) : t('library.unsorted')
      }}
      onPick={(book) => {
        onPicked?.()
        pick(book)
      }}
      onCatalogue={search}
      autoFocus={onPicked !== undefined}
    />
  )

  const visible = (b: LibraryBook) => (found ? found.has(b.id) : filter === 'all' || b.status === filter)
  const unsorted = library.books.filter((b) => b.shelfId === null)

  const head = (withSearch: boolean) => (
    <div className="library-head">
      <div className="chips" role="group">
      {FILTERS.map((f) => (
        <button key={f} type="button" className={`chip ${f !== 'all' ? `status-${f}` : ''} ${filter === f ? 'active' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
          {f === 'all' ? t('library.filterAll') : t(`status.${f}`)}
        </button>
      ))}
        <button type="button" className="chip badges-chip" onClick={() => setBadgesOpen(true)}>
          <span aria-hidden="true">🏅</span> {t('badges.chip', { count: achievements.earned.size, total: BADGES.length })}
        </button>
      </div>
      <div className="library-tools">
        {withSearch && count > 0 && searchField()}
        {!roomUnavailable && (
          <div className="view-toggle" role="group" aria-label={t('room.viewLabel')}>
            <button type="button" className={mode === 'room' ? 'active' : ''} aria-pressed={mode === 'room'} onClick={() => onMode('room')}>{t('room.view')}</button>
            <button type="button" className={mode === 'list' ? 'active' : ''} aria-pressed={mode === 'list'} onClick={() => onMode('list')}>{t('room.list')}</button>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <section className="library">
      {head(true)}

      {roomUnavailable && <p className="preview-note">{t('room.unavailable')}</p>}
      {tooSlow && !inRoom && !roomUnavailable && (
        <p className="preview-note" role="status">{t(tooSlow === 'lost' ? 'room.tooSlowLost' : 'room.tooSlow')}</p>
      )}
      {!inRoom && guide}

      {inRoom ? (
        <>
          <LibraryRoom
            key={dark ? 'dark' : 'light'}
            dark={dark}
            library={library}
            filter={filter}
            found={found}
            search={count > 0 ? searchField : null}
            onSearchClosed={() => setQuery('')}
            onEditShelf={setEditing}
            onAddShelf={() => setEditing('new')}
            onUnavailable={() => setRoomUnavailable(true)}
            stayAnyway={tooSlow !== null}
            onTooSlow={(reason) => {
              setTooSlow(reason)
              onMode('list')
            }}
            onLeave={onLeave}
            extras={head(false)}
            arrivals={arrivals}
            inviteLabel={t(count ? 'guide.invite.next' : 'guide.invite.first')}
            onInvite={() => setSheetOpen(true)}
            suggestion={suggestion}
            onDismissSuggestion={onDismissSuggestion}
            similar={similar}
            onAdded={onAdded}
            decorLevel={decorLevel(count)}
            overlay={guide || undefined}
            walkTo={walkTo}
            badges={board}
            onBadges={() => setBadgesOpen(true)}
            earnedBadges={achievements.state.earned}
          />
          {editing && (
            <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setEditing(null) }}>
              <div className="detail editor-dialog">
                <h2>{editing === 'new' ? t('library.addShelf') : shelfLabel(library.shelves.find((s) => s.id === editing)!, t)}</h2>
                <CategoryEditor
                  shelf={editing === 'new' ? undefined : library.shelves.find((s) => s.id === editing)}
                  onSave={(category, label) => {
                    if (editing === 'new') library.addShelf(category, label)
                    else library.changeShelfCategory(editing, category, label)
                    setEditing(null)
                  }}
                  onRemove={editing === 'new' ? undefined : () => { library.removeShelf(editing); setEditing(null) }}
                  onCancel={() => setEditing(null)}
                />
              </div>
            </div>
          )}
        </>
      ) : (
      <>

      <div className="bookcase">
        {library.shelves.map((shelf) => (
          <div key={shelf.id} className="shelf">
            {editing === shelf.id ? (
              <CategoryEditor
                shelf={shelf}
                onSave={(category, label) => { library.changeShelfCategory(shelf.id, category, label); setEditing(null) }}
                onRemove={() => { library.removeShelf(shelf.id); setEditing(null) }}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <button type="button" className="shelf-sign" onClick={() => setEditing(shelf.id)} title={t('library.changeCategory')}>
                {shelfLabel(shelf, t)}
              </button>
            )}
            <Board books={library.books.filter((b) => b.shelfId === shelf.id)} visible={visible} {...shelfProps} />
          </div>
        ))}

        <div className="shelf">
          <div className="board board-invite">
            <button type="button" className="invite-slot" onClick={() => setSheetOpen(true)}>
              <span aria-hidden="true">+</span>
              {t(count ? 'guide.invite.next' : 'guide.invite.first')}
            </button>
          </div>
        </div>

        {editing === 'new' ? (
          <div className="shelf">
            <CategoryEditor
              onSave={(category, label) => { library.addShelf(category, label); setEditing(null) }}
              onCancel={() => setEditing(null)}
            />
          </div>
        ) : (
          <button type="button" className="add-shelf" onClick={() => setEditing('new')}>+ {t('library.addShelf')}</button>
        )}
      </div>

      <div className="unsorted-box">
        <h3>{t('library.unsorted')}</h3>
        <p className="muted">{t('library.unsortedHint')}</p>
        <Board books={unsorted} visible={visible} {...shelfProps} />
      </div>

      {taking && (
        <FlyingBook
          book={taking.book}
          from={taking.from}
          onArrived={() => {
            setOpenedId(taking.book.id)
            setTaking(null)
          }}
        />
      )}
      {opened && (
        <div className="list-book-layer">
          <BookDetail
            variant="book"
            book={opened}
            library={library}
            onClose={putBack}
            onAdded={onAdded}
            onRead={(url) => readOpened(opened.id, url)}
            similar={similar}
          />
        </div>
      )}

      </>
      )}

      {sheetOpen && (
        <AddBookSheet
          suggestions={fresh}
          classics={count < TASTE_GOAL || suggestions.kind === 'classics'}
          onScan={scan}
          onSearch={() => search()}
          onAdd={add}
          onDismissSuggestion={onDismissSuggestion}
          onImport={() => { setSheetOpen(false); setImportOpen(true) }}
          onClose={() => setSheetOpen(false)}
        />
      )}
      {importOpen && <GoodreadsImport library={library} onClose={() => setImportOpen(false)} />}
      {badgesOpen && (
        <BadgesDialog
          books={library.books}
          feats={achievements.state.feats}
          earned={achievements.earned}
          reasons={achievements.state.reasons}
          onShow={inRoom ? (what) => {
            setBadgesOpen(false)
            setWalkTo('badge' in what ? { to: 'reward', id: what.badge } : { to: 'decor', index: what.decor })
          } : undefined}
          onClose={() => setBadgesOpen(false)}
        />
      )}
      {scanning && (
        <IsbnScanner
          onClose={() => setScanning(false)}
          onFound={(isbn) => void lookUpIsbn(isbn)}
          readCoverWithAi={readCoverWithAi}
          hasResults={async (query) => (await searchBooks({ text: query, field: 'all', freeOnly: false, language: 'any' })).length > 0}
          onCover={(query) => search(query)}
        />
      )}

      <p className="storage-note">{t(library.syncStatus !== 'local' ? 'library.storageNoteAccount' : backendConfigured ? 'library.storageNoteGuest' : 'library.storageNote')}</p>
    </section>
  )
}

interface BoardProps {
  books: LibraryBook[]
  visible: (b: LibraryBook) => boolean
  onOpen: (b: LibraryBook, spine: HTMLElement) => void
  arriving: Set<string>
  /** Books taken off the shelf right now: their place stays empty. */
  out: Set<string>
  /** The book that slides back into its place after it was closed. */
  returning: string | null
  onReturned: () => void
}

function Board({ books, visible, onOpen, arriving, out, returning, onReturned }: BoardProps) {
  const { t } = useTranslation()
  return (
    <div className="board">
      {books.length === 0 && <span className="board-empty">{t('library.emptyShelf')}</span>}
      {books.map((book) => (
        <Spine
          key={book.id}
          book={book}
          className={`${visible(book) ? '' : 'faded'} ${arriving.has(book.id) ? 'arriving' : ''} ${out.has(book.id) ? 'taken' : ''} ${returning === book.id ? 'returning' : ''}`}
          onOpen={onOpen}
          onAnimationEnd={returning === book.id ? onReturned : undefined}
        />
      ))}
    </div>
  )
}

interface EditorProps {
  shelf?: Shelf
  onSave: (category: string, customLabel?: string) => void
  onRemove?: () => void
  onCancel: () => void
}

function CategoryEditor({ shelf, onSave, onRemove, onCancel }: EditorProps) {
  const { t } = useTranslation()
  const [category, setCategory] = useState(shelf?.category ?? CATEGORIES[0].key)
  const [custom, setCustom] = useState(shelf?.customLabel ?? '')
  const canSave = category !== 'custom' || custom.trim().length > 0

  return (
    <form
      className="category-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (canSave) onSave(category, category === 'custom' ? custom.trim() : undefined)
      }}
    >
      <label>
        <span>{t('library.changeCategory')}</span>
        <select value={category} onChange={(e) => setCategory(e.target.value)} autoFocus>
          {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{t(`categories.${c.key}`)}</option>)}
          <option value="custom">{t('library.customCategory')}</option>
        </select>
      </label>
      {category === 'custom' && (
        <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={t('library.customPlaceholder')} />
      )}
      <div className="editor-buttons">
        <button type="submit" className="primary" disabled={!canSave}>{t('library.save')}</button>
        <button type="button" onClick={onCancel}>{t('library.cancel')}</button>
        {onRemove && <button type="button" className="danger remove-shelf" onClick={onRemove}>{t('library.removeShelf')}</button>}
      </div>
    </form>
  )
}
