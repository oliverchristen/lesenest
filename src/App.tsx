import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAccount } from './backend/useAccount'
import { AccountMenu } from './components/AccountMenu'
import { AiConsentDialog } from './components/AiConsentDialog'
import { BookDetail } from './components/BookDetail'
import { PrivacyPolicy } from './components/PrivacyPolicy'
import { LibraryView } from './components/LibraryView'
import { SearchView } from './components/SearchView'
import { SeriesNewsPanel } from './components/SeriesNewsPanel'
import { Welcome } from './components/Welcome'
import { UI_LANGUAGES } from './i18n'
import { albumizeUrl, artgraderUrl } from './otherApps'
import { useLibrary } from './library/useLibrary'
import { useDescriptionPreload } from './library/useDescriptionPreload'
import { usePageCounts } from './library/usePageCounts'
import { useOwnCoverSync } from './cover/useOwnCoverSync'
import { markIntroSeen, shouldShowIntro } from './onboarding/firstRun'
import { useEntryPending } from './onboarding/entryGate'
import { appUrl, canShareApp, shareApp } from './ui/share'
import { NestMark } from './components/NestMark'
import { TabIcon } from './components/TabIcon'
import { NewVersion } from './components/NewVersion'
import { useNewVersion } from './pwa/newVersion'
import { hashFor, libraryModeFromHash, routeFromHash, type LibraryMode, type Route, type View } from './navigation/routes'
import type { Book } from './types'
import { PERSONAL_FROM, workKey } from './suggestions/taste'
import { clearAiSuggestions, useSuggestions } from './suggestions/useSuggestions'
import { useDismissals } from './suggestions/useDismissals'
import { useSeriesNews } from './series/useSeriesNews'
import { useSuggestionPicks } from './achievements/store'

function currentRoute(): Route {
  const { route, canonical } = routeFromHash(window.location.hash)
  if (canonical) history.replaceState(null, '', canonical)
  return route
}

/** How long a note stays, and one that offers «Undo». */
const TOAST_MS = 2600
const UNDO_MS = 6000

export default function App() {
  const { t, i18n } = useTranslation()
  const { backend, account } = useAccount()
  const remote = useMemo(() => (backend && account ? { accountId: account.id, library: backend.library(account) } : null), [backend, account])
  const library = useLibrary(remote)
  usePageCounts(library)
  useOwnCoverSync(library, backend, account?.id)

  // «For you»: catalogue suggestions for everyone, AI suggestions for signed-in adults who switched them on.
  const aiOn = Boolean(account?.aiSuggestions?.consentedAt)
  const aiSource = useMemo(
    () => (backend && account && aiOn ? { accountId: account.id, suggest: backend.suggestBooks.bind(backend) } : null),
    [backend, account, aiOn],
  )
  // Suggestions the reader dismissed stay out of «For you» for good.
  const dismissals = useDismissals(backend, account)
  const suggestions = useSuggestions(library.books, i18n.language, aiSource, dismissals)
  // New volumes of series the reader collects, found daily on the server; shown above the library.
  const seriesNews = useSeriesNews(backend, account, library.books)
  // Books taken from «For you» count towards a badge.
  const suggestedIds = useMemo(() => suggestions.items.map((s) => s.book.id), [suggestions.items])
  useSuggestionPicks(library.books, suggestedIds)
  const [aiConsentOpen, setAiConsentOpen] = useState(false)
  // Hides the offer at once; the account confirms the answer a moment later.
  const [aiAnswered, setAiAnswered] = useState(false)
  const offerAi = backend && account && !aiOn && !aiAnswered && !account.aiSuggestions?.declinedAt && library.books.length >= PERSONAL_FROM
  const declineAi = () => {
    setAiAnswered(true)
    setAiConsentOpen(false)
    backend?.setAiSuggestions('declined').catch(() => {})
  }
  const switchAiOff = async () => {
    if (!backend || !account) return
    await backend.setAiSuggestions('off')
    clearAiSuggestions(account.id)
  }

  // Sign-in emails follow the language the app was last used in.
  useEffect(() => {
    if (backend && account) backend.setLanguage(i18n.language).catch(() => {})
  }, [backend, account, i18n.language])
  const [route, setRoute] = useState<Route>(currentRoute)
  // The tab shown under the privacy policy and when it closes.
  const [lastView, setLastView] = useState<View>(() => (route === 'privacy' ? 'library' : route))
  const view: View = route === 'privacy' ? lastView : route
  // The library view last shown: coming back from another page opens it again.
  const [libraryMode, setLibraryMode] = useState<LibraryMode>(() => libraryModeFromHash(window.location.hash) ?? 'room')
  const [openBook, setOpenBook] = useState<Book | null>(null)
  // A book from the row «Similar books»: it opens on top, and closing it leads back to the book the reader came from.
  const [similarBook, setSimilarBook] = useState<Book | null>(null)
  const similar = { dismissed: dismissals.keys, onOpen: setSimilarBook }
  // A short note; after a dismissal it names the work, so that can be taken back.
  const [note, setNote] = useState<{ text: string; undoKey?: string } | null>(null)
  const setToast = useCallback((text: string) => setNote({ text }), [])
  const dismissSuggestion = (book: Book) => {
    dismissals.dismiss(book)
    setNote({ text: t('forYou.dismissed', { title: book.title }), undoKey: workKey(book) })
  }
  // The welcome tour opens by itself on the first visit, and from the footer at any time.
  const [introOpen, setIntroOpen] = useState(() => route !== 'privacy' && shouldShowIntro())
  // It waits until the visitor has come into the library at the start.
  const entering = useEntryPending()
  useDescriptionPreload(library, entering)
  const newVersion = useNewVersion()
  // A search the library asked for: a query to run (a scanned ISBN, a read cover) or just the cursor in the field.
  const [searchRequest, setSearchRequest] = useState<{ query: string | null } | null>(null)

  // Every page has its own address, so links work and the browser's back button goes back a page.
  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      const next = currentRoute()
      setRoute(next)
      const mode = libraryModeFromHash(window.location.hash)
      if (mode) setLibraryMode(mode)
      // A new page starts at its top, not where the last one was scrolled to. The library's two views are one page.
      if (routeFromHash(new URL(e.oldURL).hash).route !== next) window.scrollTo(0, 0)
      if (next !== 'privacy') setLastView(next)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = useCallback((next: Route, mode: LibraryMode = libraryMode) => {
    const hash = hashFor(next, mode)
    if (window.location.hash !== `#${hash}`) window.location.hash = hash
  }, [libraryMode])

  // The logo leads to the start page: the library.
  const [searchVisits, setSearchVisits] = useState(0)
  const goHome = () => {
    setOpenBook(null)
    navigate('library')
    window.scrollTo(0, 0)
  }

  // From the library to the search: a fresh page with the query running, or the cursor in the field.
  const openSearch = (query?: string) => {
    setOpenBook(null)
    setSearchRequest({ query: query ?? null })
    setSearchVisits((n) => n + 1)
    navigate('discover')
    window.scrollTo(0, 0)
  }

  const showForYou = () => {
    setSearchRequest(null)
    setSearchVisits((n) => n + 1)
    navigate('discover')
    window.scrollTo(0, 0)
  }

  const closeIntro = useCallback(() => {
    markIntroSeen()
    setIntroOpen(false)
  }, [])

  useEffect(() => {
    document.title = `${t('app.title')} · ${t('app.subtitle')}`
  }, [t, i18n.language])

  // Share the app itself: the phone's share sheet, or a copied link on computers.
  const share = async () => {
    const url = appUrl(window.location)
    const result = await shareApp({ title: `${t('app.title')} · ${t('app.subtitle')}`, text: t('app.shareText'), url })
    if (result === 'copied') setToast(t('app.linkCopied'))
    else if (result === 'failed') setToast(t('app.shareFailed', { url }))
  }

  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => setNote(null), note.undoKey ? UNDO_MS : TOAST_MS)
    return () => clearTimeout(id)
  }, [note])

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1>
            <a
              href={`#${hashFor('library', libraryMode)}`}
              className="home-link"
              onClick={(e) => {
                e.preventDefault()
                goHome()
              }}
            >
              {t('app.title')}
              <NestMark />
            </a>
          </h1>
          <p className="subtitle">{t('app.subtitle')}</p>
        </div>
        <div className="top-actions">
        <label className="ui-language" title={t('app.uiLanguage')}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
          </svg>
          <span className="sr-only">{t('app.uiLanguage')}</span>
          <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
            {UI_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.code.toUpperCase()} · {l.label}</option>)}
          </select>
        </label>
        {canShareApp(window.location) && (
          <button type="button" className="share-button" onClick={share} aria-label={t('app.share')} title={t('app.share')}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
              <path d="M8 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2" />
            </svg>
          </button>
        )}
        {backend && <AccountMenu backend={backend} account={account} syncStatus={library.syncStatus} onRetry={library.retrySync} aiSuggestionsOn={aiOn} onAiSuggestionsOn={() => setAiConsentOpen(true)} onAiSuggestionsOff={switchAiOff} />}
        </div>
      </header>

      <main>
        {route === 'privacy'
          ? <PrivacyPolicy onClose={() => navigate(lastView)} />
          : view === 'discover'
            ? <SearchView key={searchVisits} initialQuery={searchRequest?.query} focusSearch={searchRequest !== null && !searchRequest.query} library={library} onOpen={setOpenBook} onAdded={setToast} readCoverWithAi={backend && account ? (image) => backend.readCover(image) : undefined} suggestions={suggestions} onDismiss={dismissSuggestion} onOfferAi={offerAi ? () => setAiConsentOpen(true) : undefined} />
            : (
              <>
                <SeriesNewsPanel news={seriesNews} onOpen={setOpenBook} />
                <LibraryView
                  library={library}
                  mode={libraryMode}
                  onMode={(mode) => navigate('library', mode)}
                  onOpen={setOpenBook}
                  onLeave={() => navigate('discover')}
                  suggestions={suggestions}
                  onDismissSuggestion={dismissSuggestion}
                  similar={similar}
                  onAdded={setToast}
                  onSearch={openSearch}
                  onShowForYou={showForYou}
                  readCoverWithAi={backend && account ? (image) => backend.readCover(image) : undefined}
                  introOpen={introOpen}
                />
              </>
            )}
      </main>

      <footer className="site-footer">
        <button type="button" className="link footer-link" onClick={() => setIntroOpen(true)}>{t('intro.open')}</button>
        <a href="#privacy">{t('legal.privacy')}</a>
        <a href="https://github.com/oliverchristen/lesenest" target="_blank" rel="noreferrer">{t('legal.sourceCode')}</a>
        <p className="more-tools">{t('legal.moreTools')} <a href={albumizeUrl(i18n.language)}>Albumize</a> ({t('legal.albumize')}) · <a href={artgraderUrl(i18n.language)}>ArtGrader</a> ({t('legal.artgrader')})</p>
      </footer>

      <nav className="tabs">
        {(['library', 'discover'] as View[]).map((v) => (
          <button key={v} type="button" className={view === v ? 'active' : ''} aria-current={route === v} onClick={() => { if (v === 'discover') setSearchRequest(null); navigate(v) }}>
            <TabIcon view={v} />
            {t(`nav.${v}`)}
            {v === 'library' && library.books.length > 0 && <span className="count">{library.books.length}</span>}
            {v === 'library' && seriesNews.unseen > 0 && <span className="tab-dot" role="img" aria-label={t('series.tabDot', { count: seriesNews.unseen })} />}
          </button>
        ))}
      </nav>

      {openBook && (
        <BookDetail
          book={openBook}
          library={library}
          onClose={() => setOpenBook(null)}
          onAdded={setToast}
          onDismiss={suggestedIds.includes(openBook.id) ? () => { setOpenBook(null); dismissSuggestion(openBook) } : undefined}
          similar={similar}
        />
      )}
      {similarBook && (
        <BookDetail
          key={similarBook.id}
          book={similarBook}
          library={library}
          onClose={() => setSimilarBook(null)}
          onAdded={setToast}
          onDismiss={() => { setSimilarBook(null); dismissSuggestion(similarBook) }}
          similar={similar}
        />
      )}
      {aiConsentOpen && backend && account && (
        <AiConsentDialog
          onAccept={async () => {
            await backend.setAiSuggestions('on')
            setAiAnswered(true)
            setAiConsentOpen(false)
          }}
          onDecline={declineAi}
          onClose={() => setAiConsentOpen(false)}
        />
      )}
      {introOpen && !entering && <Welcome onClose={closeIntro} />}
      {/* The region is always there: screen readers only announce changes inside a region they know. */}
      <div role="status">{newVersion && !entering && <NewVersion />}</div>
      {note && (
        <div className={note.undoKey ? 'toast toast-undo' : 'toast'} role="status">
          {note.text}
          {note.undoKey && (
            <button type="button" className="link" onClick={() => { dismissals.undo(note.undoKey!); setNote(null) }}>{t('forYou.undo')}</button>
          )}
        </div>
      )}
    </div>
  )
}
