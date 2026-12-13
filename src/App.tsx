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
import { useLibrary } from './library/useLibrary'
import { markIntroSeen, shouldShowIntro } from './onboarding/firstRun'
import { appUrl, canShareApp, shareApp } from './ui/share'
import { routeFromHash, type Route, type View } from './navigation/routes'
import type { Book } from './types'
import { PERSONAL_FROM } from './suggestions/taste'
import { clearAiSuggestions, useSuggestions } from './suggestions/useSuggestions'
import { useSeriesNews } from './series/useSeriesNews'

function currentRoute(): Route {
  const { route, canonical } = routeFromHash(window.location.hash)
  if (canonical) history.replaceState(null, '', canonical)
  return route
}

export default function App() {
  const { t, i18n } = useTranslation()
  const { backend, account } = useAccount()
  const remote = useMemo(() => (backend && account ? { accountId: account.id, library: backend.library(account) } : null), [backend, account])
  const library = useLibrary(remote)

  // «For you»: catalogue suggestions for everyone, AI suggestions for signed-in adults who switched them on.
  const aiOn = Boolean(account?.aiSuggestions?.consentedAt)
  const aiSource = useMemo(
    () => (backend && account && aiOn ? { accountId: account.id, suggest: backend.suggestBooks.bind(backend) } : null),
    [backend, account, aiOn],
  )
  const suggestions = useSuggestions(library.books, i18n.language, aiSource)
  // New volumes of series the reader collects, found weekly on the server; shown above the library.
  const seriesNews = useSeriesNews(backend, account, library.books)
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
  const [lastView, setLastView] = useState<View>(() => (route === 'privacy' ? 'discover' : route))
  const view: View = route === 'privacy' ? lastView : route
  const [openBook, setOpenBook] = useState<Book | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  // The welcome tour opens by itself on the first visit, and from the footer at any time.
  const [introOpen, setIntroOpen] = useState(() => route !== 'privacy' && shouldShowIntro())
  // An example search the tour's demo starts on the discover page.
  const [demoQuery, setDemoQuery] = useState<string | null>(null)

  // Every page has its own address, so links work and the browser's back button goes back a page.
  useEffect(() => {
    const onHash = () => {
      const next = currentRoute()
      setRoute(next)
      // A new page starts at its top, not where the last one was scrolled to.
      window.scrollTo(0, 0)
      if (next !== 'privacy') setLastView(next)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = useCallback((next: Route) => {
    if (window.location.hash !== `#${next}`) window.location.hash = next
  }, [])

  // The logo leads to the start page: the discover tab with a fresh search.
  const [homeVisits, setHomeVisits] = useState(0)
  const goHome = () => {
    setOpenBook(null)
    setDemoQuery(null)
    setHomeVisits((n) => n + 1)
    navigate('discover')
    window.scrollTo(0, 0)
  }

  const closeIntro = useCallback(() => {
    markIntroSeen()
    setIntroOpen(false)
  }, [])

  const startDemo = () => {
    closeIntro()
    setOpenBook(null)
    setDemoQuery(t('intro.demoQuery'))
    setHomeVisits((n) => n + 1)
    navigate('discover')
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    document.title = t('app.title')
  }, [t, i18n.language])

  // Share the app itself: the phone's share sheet, or a copied link on computers.
  const share = async () => {
    const url = appUrl(window.location)
    const result = await shareApp({ title: t('app.title'), text: t('app.shareText'), url })
    if (result === 'copied') setToast(t('app.linkCopied'))
    else if (result === 'failed') setToast(t('app.shareFailed', { url }))
  }

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(id)
  }, [toast])

  return (
    <div className="app">
      <header className="top">
        <h1>
          <a
            href="#discover"
            className="home-link"
            onClick={(e) => {
              e.preventDefault()
              goHome()
            }}
          >
            {t('app.title')}
          </a>
        </h1>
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
            ? <SearchView key={homeVisits} initialQuery={demoQuery} library={library} onOpen={setOpenBook} onAdded={setToast} readCoverWithAi={backend && account ? (image) => backend.readCover(image) : undefined} suggestions={suggestions} onOfferAi={offerAi ? () => setAiConsentOpen(true) : undefined} />
            : (
              <>
                <SeriesNewsPanel news={seriesNews} onOpen={setOpenBook} />
                <LibraryView library={library} onOpen={setOpenBook} onLeave={() => navigate('discover')} />
              </>
            )}
      </main>

      <footer className="site-footer">
        <button type="button" className="link footer-link" onClick={() => setIntroOpen(true)}>{t('intro.open')}</button>
        <a href="#privacy">{t('legal.privacy')}</a>
        <a href="https://github.com/oliverchristen/lesenest" target="_blank" rel="noreferrer">{t('legal.sourceCode')}</a>
      </footer>

      <nav className="tabs">
        {(['discover', 'library'] as View[]).map((v) => (
          <button key={v} type="button" className={view === v ? 'active' : ''} aria-current={route === v} onClick={() => navigate(v)}>
            {t(`nav.${v}`)}
            {v === 'library' && library.books.length > 0 && <span className="count">{library.books.length}</span>}
            {v === 'library' && seriesNews.unseen > 0 && <span className="tab-dot" role="img" aria-label={t('series.tabDot', { count: seriesNews.unseen })} />}
          </button>
        ))}
      </nav>

      {openBook && <BookDetail book={openBook} library={library} onClose={() => setOpenBook(null)} onAdded={setToast} />}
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
      {introOpen && <Welcome onClose={closeIntro} onDemo={startDemo} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
