import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Library } from '../library/useLibrary'
import type { Book, ReadingStatus } from '../types'
import type { Arrivals } from '../library/useArrivals'
import { BookDetail } from './BookDetail'
import type { SimilarAccess } from './SimilarBooks'
import { colorFor } from '../library/colors'
import { languageCode } from '../library/languages'
import { shelfLabel } from '../library/labels'
import type { LibraryScene, Weather } from '../room/LibraryScene'
import { defaultWeather, seasonOf } from '../room/season'
import { LocationDenied, fetchLiveWeather } from '../weather/live'
import { SMALL_TOUCH_SCREEN, TOUCH_SCREEN, useMediaQuery } from '../ui/useMediaQuery'
import type { BoardBadge } from '../room/furniture'
import { petCat } from '../achievements/store'
import { aprilFoolsRighted, bookBirthday, isAprilFools, rememberAprilFoolsRighted } from '../eggs/eggs'
import { enteredThisSession, entryPending, entryStarted, finishEntry, markEnteredThisSession } from '../onboarding/entryGate'
import { prefetchDetails } from '../api/openLibrary'

const WEATHERS: Weather[] = ['snow', 'sunny', 'rain', 'clear']
/** The chosen weather: one of the fixed ones, or 'live' for the weather at the user's rough location. */
type WeatherMode = Weather | 'live'
/** Only the choice is remembered, never the location. */
const WEATHER_KEY = 'lesenest/room-weather'
/** How often the live weather is refreshed while the room is open. */
const LIVE_REFRESH = 30 * 60_000

/** The remembered choice; without one the weather goes with the season. */
function loadWeatherMode(fallback: Weather): WeatherMode {
  try {
    const stored = localStorage.getItem(WEATHER_KEY)
    return stored === 'live' || WEATHERS.includes(stored as Weather) ? (stored as WeatherMode) : fallback
  } catch {
    return fallback
  }
}

function saveWeatherMode(mode: WeatherMode): void {
  try { localStorage.setItem(WEATHER_KEY, mode) } catch { /* not stored */ }
}

interface Props {
  /** Dark colours. The room is built for one of the two, so the parent mounts a new one when this changes. */
  dark: boolean
  library: Library
  filter: ReadingStatus | 'all'
  /** Books the search in the library found, or null while nothing is searched; the others fade. */
  found: Set<string> | null
  /** The search field, for when the room fills the screen and covers the one above it; null in an empty library. */
  search: ((onPicked: () => void) => ReactNode) | null
  /** The search field in the room was closed. */
  onSearchClosed: () => void
  onEditShelf: (id: string) => void
  onAddShelf: () => void
  onUnavailable: () => void
  /** The device could not keep up with the room, even at its lowest level, or lost its graphics. */
  onTooSlow: (reason: 'slow' | 'lost') => void
  /** The visitor came back to the room after it handed over to the list in this visit: it stays. */
  stayAnyway: boolean
  /** The visitor walked out through the door. */
  onLeave: () => void
  /** Filters and the view switch: on phones the room fills the screen, so they move into its menu. */
  extras?: ReactNode
  /** Books new since the room was last seen: they fly in, and the room walks to the newest. */
  arrivals: Arrivals
  /** Words on the inviting empty shelf. */
  inviteLabel: string
  /** The empty shelf was tapped. */
  onInvite: () => void
  /** A suggestion to lean into the empty shelf; tapped, it opens like the shelved books. */
  suggestion: Book | null
  /** Dismisses the opened suggestion for good; the next one leans in its place. */
  onDismissSuggestion: (book: Book) => void
  /** For the row of similar books in the details. */
  similar: SimilarAccess
  /** A book was added from the opened suggestion. */
  onAdded: (message: string) => void
  /** Pieces of decoration earned. */
  decorLevel: number
  /** The guide's card, shown over the bottom of the room. */
  overlay?: ReactNode
  /** Asks the room to walk somewhere; a new object each time. */
  walkTo?: RoomWalk | null
  /** The badges on the board on the back wall. */
  badges: BoardBadge[]
  /** The board of badges was tapped. */
  onBadges: () => void
  /** Badges earned, whose rewards stand in the room. */
  earnedBadges: string[]
}

export type RoomWalk = { to: 'invite' } | { to: 'decor'; index: number } | { to: 'badges' } | { to: 'reward'; id: string } | { to: 'book'; id: string }

/** Rooms on screen; one at a time in practice. */
let mountedRooms = 0

export function LibraryRoom({ dark, library, filter, found, search, onSearchClosed, onEditShelf, onAddShelf, onUnavailable, onTooSlow, stayAnyway, onLeave, extras, arrivals, inviteLabel, onInvite, suggestion, onDismissSuggestion, similar, onAdded, decorLevel, overlay, walkTo, badges, onBadges, earnedBadges }: Props) {
  const { t } = useTranslation()
  // On phones the room fills the whole screen, so wiping never has to scroll the page past it.
  const immersive = useMediaQuery(SMALL_TOUCH_SCREEN)
  const touch = useMediaQuery(TOUCH_SCREEN)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [hintSeen, setHintSeen] = useState(false)
  const mount = useRef<HTMLDivElement>(null)
  const scene = useRef<LibraryScene | null>(null)
  const [ready, setReady] = useState(false)
  // At the start the visitor first comes in from outside; the room's own cards and walks wait for that.
  const [entered, setEntered] = useState(() => !entryPending())
  const [fading, setFading] = useState(false)
  const [hover, setHover] = useState<{ label: string; x: number; y: number } | null>(null)
  // The day the room was opened, for the season, birthdays and 1 April.
  const [today] = useState(() => new Date())
  const usualWeather = defaultWeather(seasonOf(today), dark)
  const [weatherMode, setWeatherMode] = useState<WeatherMode>(() => loadWeatherMode(usualWeather))
  /** The last fixed weather, shown until the live weather has arrived and when it fails. */
  const [manualWeather, setManualWeather] = useState<Weather>(() => {
    const mode = loadWeatherMode(usualWeather)
    return mode === 'live' ? usualWeather : mode
  })
  const [liveWeather, setLiveWeather] = useState<Weather | null>(null)
  const [weatherNote, setWeatherNote] = useState<'consent' | 'loading' | 'denied' | 'failed' | null>(null)
  const weather = weatherMode === 'live' && liveWeather ? liveWeather : manualWeather
  /** The book taken out; a suggestion keeps its own book, since it is not in the library (yet). */
  const [held, setHeld] = useState<{ id: string; open: boolean; book?: Book } | null>(null)
  const [readLink, setReadLink] = useState<string | null>(null)
  const callbacks = useRef({ onEditShelf, onLeave, onInvite, onBadges, onTooSlow, books: library.books, suggestion })
  useEffect(() => {
    callbacks.current = { onEditShelf, onLeave, onInvite, onBadges, onTooSlow, books: library.books, suggestion }
  })

  useEffect(() => {
    let disposed = false
    let instance: LibraryScene | null = null
    let fadeTimer: ReturnType<typeof setTimeout> | undefined
    mountedRooms += 1
    ;(async () => {
      await document.fonts?.ready
      if (disposed || !mount.current) return
      try {
        const { LibraryScene } = await import('../room/LibraryScene')
        if (disposed || !mount.current) return
        instance = new LibraryScene(mount.current, {
          onOpenBook: (id) => {
            const offered = callbacks.current.suggestion
            setHeld({ id, open: false, book: offered?.id === id ? offered : undefined })
          },
          onBookPresented: (id) => {
            setHeld((h) => (h?.id === id ? { ...h, open: true } : h))
            // Hide the 3D book once the opened pages cover it.
            setTimeout(() => scene.current?.setPresentedHidden(true), 250)
          },
          onEditShelf: (id) => {
            if (document.fullscreenElement) void document.exitFullscreen()
            callbacks.current.onEditShelf(id)
          },
          onHover: (label, x, y) => setHover(label ? { label, x, y } : null),
          onLeave: () => {
            if (document.fullscreenElement) void document.exitFullscreen()
            callbacks.current.onLeave()
          },
          onInvite: () => {
            if (document.fullscreenElement) void document.exitFullscreen()
            callbacks.current.onInvite()
          },
          onPetCat: petCat,
          onRighted: () => rememberAprilFoolsRighted(new Date()),
          onBadges: () => {
            if (document.fullscreenElement) void document.exitFullscreen()
            callbacks.current.onBadges()
          },
          onEntered: () => {
            setEntered(true)
            finishEntry()
          },
          onTooSlow: (reason) => {
            if (document.fullscreenElement) void document.exitFullscreen()
            finishEntry()
            callbacks.current.onTooSlow(reason)
          },
        }, dark ? 'dark' : 'light', stayAnyway, seasonOf(today), weather)
        scene.current = instance
        setReady(true)
        if (entryPending()) {
          const kind = instance.enter(enteredThisSession())
          markEnteredThisSession()
          entryStarted()
          if (kind === 'fade') {
            setFading(true)
            fadeTimer = setTimeout(() => {
              setEntered(true)
              finishEntry()
            }, 700)
          }
        } else {
          setEntered(true)
        }
      } catch {
        finishEntry()
        onUnavailable()
      }
    })()
    return () => {
      disposed = true
      clearTimeout(fadeTimer)
      instance?.dispose()
      scene.current = null
      mountedRooms -= 1
      // Leaving the library before the way in ended: nothing waits for it any more. Not when the room
      // is only mounted again straight away (React's strict mode does that during development).
      setTimeout(() => { if (mountedRooms === 0) finishEntry() }, 0)
    }
    // The scene lives as long as the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (ready) scene.current?.setDoorLabel(t('room.door'))
  }, [ready, t])

  useEffect(() => {
    if (ready && isAprilFools(today) && !aprilFoolsRighted(today)) scene.current?.setUpsideDown(true)
  }, [ready, today])

  useEffect(() => {
    if (ready) scene.current?.setWeather(weather)
  }, [ready, weather])

  // Live weather: fetch now and every half hour. Without permission or on errors the fixed choice stays.
  useEffect(() => {
    if (weatherMode !== 'live') return
    let cancelled = false
    const load = () => {
      fetchLiveWeather().then(
        (live) => {
          if (cancelled) return
          setLiveWeather(live)
          setWeatherNote(null)
        },
        (error: unknown) => {
          if (cancelled) return
          if (error instanceof LocationDenied) {
            setWeatherMode(manualWeather)
            saveWeatherMode(manualWeather)
            setWeatherNote('denied')
          } else {
            setWeatherNote('failed')
          }
        },
      )
    }
    load()
    const timer = setInterval(load, LIVE_REFRESH)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [weatherMode, manualWeather])

  const labels = useMemo(() => new Map(library.shelves.map((s) => [s.id, shelfLabel(s, t)])), [library.shelves, t])

  useEffect(() => {
    if (!ready || !scene.current) return
    scene.current.update(
      library.books.map((book) => ({
        book,
        color: colorFor(book.id),
        languageCode: book.language ? languageCode(book.language) : null,
        faded: found ? !found.has(book.id) : filter !== 'all' && book.status !== filter,
        arriving: arrivals.ids.has(book.id),
        birthday: bookBirthday(book.addedAt, today) !== null,
      })),
      library.shelves,
      labels,
    )
  }, [ready, library.books, library.shelves, labels, filter, found, arrivals, today])

  // A new book: walk to where it went, so its flight ends in view.
  const latest = arrivals.latest
  useEffect(() => {
    if (!ready || !entered || !latest) return
    const id = setTimeout(() => scene.current?.focusBook(latest), 120)
    return () => clearTimeout(id)
  }, [ready, entered, latest, arrivals])

  // A book just taken up for reading goes onto the table by the armchair: look there.
  const statuses = useRef<Map<string, string> | null>(null)
  useEffect(() => {
    if (!ready) return
    const before = statuses.current
    statuses.current = new Map(library.books.map((b) => [b.id, b.status]))
    if (!before || held) return
    const started = library.books.find((b) => b.status === 'reading' && before.has(b.id) && before.get(b.id) !== 'reading')
    if (started) scene.current?.focusBook(started.id)
    // Only status changes matter here, not opening or closing a book.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, library.books])

  useEffect(() => {
    if (ready) scene.current?.setInviteLabel(inviteLabel, t('guide.invite.plaque'))
  }, [ready, inviteLabel, t])

  useEffect(() => {
    if (!ready) return
    scene.current?.setSuggestion(suggestion ? {
      id: suggestion.id,
      title: suggestion.title,
      language: suggestion.language,
      label: t('guide.suggestionLabel', { title: suggestion.title }),
      color: colorFor(suggestion.id),
    } : null)
  }, [ready, suggestion, t])

  useEffect(() => {
    if (ready) scene.current?.setDecor(decorLevel)
  }, [ready, decorLevel])

  useEffect(() => {
    if (ready) scene.current?.setBadges(t('badges.title'), badges, { board: t('badges.boardLabel'), cat: t('badges.catLabel') })
  }, [ready, badges, t])

  useEffect(() => {
    if (ready) scene.current?.setBadgeRewards(earnedBadges)
  }, [ready, earnedBadges])

  useEffect(() => {
    if (!ready || !entered || !walkTo) return
    if (walkTo.to === 'invite') scene.current?.goToInvite()
    else if (walkTo.to === 'badges') scene.current?.lookAtBadges()
    else if (walkTo.to === 'book')  scene.current?.fetchBook(walkTo.id)
    else if (walkTo.to === 'reward') scene.current?.lookAtReward(walkTo.id)
    else scene.current?.lookAtDecor(walkTo.index)
  }, [ready, entered, walkTo])

  // Any key skips the way in, like a tap on the room. Tab still reaches the skip button.
  useEffect(() => {
    if (!ready || entered) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Shift') return
      scene.current?.skipEntry()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, entered])

  const room = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === room.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void room.current?.requestFullscreen?.()
  }

  // The field above the room is out of sight on phones and in full screen, so the room brings its own.
  const ownSearch = search !== null && (immersive || fullscreen)
  const searchShown = ownSearch && searchOpen
  const closeSearch = () => {
    if (!searchShown) return
    setSearchOpen(false)
    onSearchClosed()
  }

  const closeBook = () => {
    setHeld(null)
    scene.current?.releaseBook()
  }

  // "Read now": the book flies onto the table by the armchair, then the text opens in a new tab.
  const readBook = (id: string, url: string) => {
    setHeld(null)
    scene.current?.releaseBook()
    library.setStatus(id, 'reading')
    scene.current?.lookAtTable()
    setTimeout(() => {
      // With 'noopener' window.open always returns null, so the opener is cut by hand instead.
      const opened = window.open(url, '_blank')
      if (opened) opened.opener = null
      // Some browsers block tabs opened after a delay; offer a link instead.
      else setReadLink(url)
    }, 1700)
  }

  // The book flies up to the visitor for almost a second: time to fetch its description.
  const heldId = held?.id
  useEffect(() => {
    const book = heldId ? library.books.find((b) => b.id === heldId) ?? held?.book : undefined
    if (book) prefetchDetails([book])
    // Only a newly taken book counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldId])
  const heldBook = held?.open ? library.books.find((b) => b.id === held.id) ?? held.book : undefined

  const chooseWeather = (value: string) => {
    // Like every other choice in the menu, this closes it, so its note never shows behind the menu.
    setMenuOpen(false)
    if (value === 'live') {
      // Explain first; the browser asks for the location only after the user agrees.
      setWeatherNote('consent')
      return
    }
    const fixed = value as Weather
    setWeatherMode(fixed)
    setManualWeather(fixed)
    setWeatherNote(null)
    saveWeatherMode(fixed)
  }

  const enableLiveWeather = () => {
    setWeatherMode('live')
    setWeatherNote('loading')
    saveWeatherMode('live')
  }

  return (
    <div ref={room} className={immersive ? 'room room-immersive' : 'room'}>
      <div
        ref={mount}
        className={fading ? 'room-canvas room-fade' : 'room-canvas'}
        aria-label={t('room.label')}
        role="application"
        onPointerDown={() => { setHintSeen(true); setMenuOpen(false); closeSearch() }}
      />
      {hover && (
        <div className="room-tooltip" style={{ left: hover.x, top: hover.y }}>{hover.label}</div>
      )}
      {ready && !entered && !fading && (
        <button type="button" className="room-skip" onClick={() => scene.current?.skipEntry()}>{t('room.skipEntry')}</button>
      )}
      {entered && <div className="room-controls">
        <button type="button" className="room-menu-button" aria-expanded={menuOpen} aria-controls="room-menu" onClick={() => { closeSearch(); setMenuOpen((o) => !o) }}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
          {menuOpen ? t('room.closeMenu') : t('room.menu')}
        </button>
        {ownSearch && (
          <button type="button" aria-expanded={searchShown} aria-controls="room-search" onClick={() => { setMenuOpen(false); if (searchShown) closeSearch(); else setSearchOpen(true) }}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              {searchShown ? <path d="M6 6l12 12M18 6L6 18" /> : <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></>}
            </svg>
            {t(searchShown ? 'library.search.close' : 'library.search.open')}
          </button>
        )}
        {document.fullscreenEnabled && !immersive && (
          <button type="button" className="room-fullscreen" onClick={toggleFullscreen}>
            {fullscreen ? t('room.exitFullscreen') : t('room.fullscreen')}
          </button>
        )}
      </div>}
      {searchShown && <div id="room-search" className="room-search">{search?.(() => setSearchOpen(false))}</div>}
      {menuOpen && (
        <div id="room-menu" className="room-menu">
          {immersive && extras}
          <button type="button" onClick={() => { scene.current?.goToEntrance(); setMenuOpen(false) }}>{t('room.entrance')}</button>
          <label className="room-shelf-select">
            <span className="sr-only">{t('room.goToShelf')}</span>
            <select value="" onChange={(e) => { if (e.target.value) { scene.current?.goToShelf(e.target.value); setMenuOpen(false) } }}>
              <option value="">{t('room.goToShelf')}</option>
              {library.shelves.map((s) => <option key={s.id} value={s.id}>{labels.get(s.id)}</option>)}
            </select>
          </label>
          <label className="room-shelf-select">
            <span className="sr-only">{t('room.weather')}</span>
            <select value={weatherMode} onChange={(e) => chooseWeather(e.target.value)}>
              <option value="live">
                {t('room.weather')}: {t('weather.live')}{weatherMode === 'live' && liveWeather ? ` (${t(`weather.${liveWeather}`)})` : ''}
              </option>
              {WEATHERS.map((w) => <option key={w} value={w}>{t('room.weather')}: {t(`weather.${w}`)}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => { setMenuOpen(false); if (document.fullscreenElement) void document.exitFullscreen(); onAddShelf() }}>+ {t('library.addShelf')}</button>
        </div>
      )}
      {heldBook && (
        <BookDetail
          variant="book"
          book={heldBook}
          library={library}
          onClose={closeBook}
          onAdded={onAdded}
          onRead={(url) => readBook(heldBook.id, url)}
          onDismiss={() => {
            closeBook()
            onDismissSuggestion(heldBook)
          }}
          similar={{
            ...similar,
            onOpen: (book) => {
              // The similar book opens outside the room, which a full screen would hide.
              if (document.fullscreenElement) void document.exitFullscreen()
              similar.onOpen(book)
            },
          }}
        />
      )}
      {readLink && (
        <a className="button primary room-read-link" href={readLink} target="_blank" rel="noreferrer" onClick={() => setReadLink(null)}>
          {t('book.read')}
        </a>
      )}
      {/* One card at a time: the menu covers the same corner, so the note waits until the menu is closed. */}
      {weatherNote && !menuOpen && !searchShown && (
        <div className="room-weather-note" role="status">
          <p>
            {t(`weather.${weatherNote}`)}
            {weatherNote !== 'denied' && (
              <> <a href="https://open-meteo.com" target="_blank" rel="noreferrer">{t('weather.credit')}</a></>
            )}
          </p>
          {weatherNote === 'consent' ? (
            <div className="room-weather-actions">
              <button type="button" className="primary" onClick={enableLiveWeather}>{t('weather.useLocation')}</button>
              <button type="button" onClick={() => setWeatherNote(null)}>{t('weather.cancel')}</button>
            </div>
          ) : weatherNote !== 'loading' && (
            <div className="room-weather-actions">
              <button type="button" onClick={() => setWeatherNote(null)}>{t('weather.dismiss')}</button>
            </div>
          )}
        </div>
      )}
      {entered && overlay && !menuOpen && !searchShown && <div className="room-guide">{overlay}</div>}
      {entered && (!immersive || (!hintSeen && !menuOpen && !searchShown && !overlay)) && <p className="room-hint">{t(touch ? 'room.hintTouch' : 'room.hint')}</p>}
    </div>
  )
}
