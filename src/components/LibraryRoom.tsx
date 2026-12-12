import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Library } from '../library/useLibrary'
import type { ReadingStatus } from '../types'
import { BookDetail } from './BookDetail'
import { colorFor } from '../library/colors'
import { languageCode } from '../library/languages'
import { shelfLabel } from '../library/labels'
import type { LibraryScene, Weather } from '../room/LibraryScene'
import { DEFAULT_ROOM_THEME, ROOM_THEMES, type RoomThemeId } from '../room/themes'
import { LocationDenied, fetchLiveWeather } from '../weather/live'
import { SMALL_TOUCH_SCREEN, TOUCH_SCREEN, useMediaQuery } from '../ui/useMediaQuery'

const THEME_KEY = 'my-library/room-theme'

function loadTheme(): RoomThemeId {
  try {
    const stored = localStorage.getItem(THEME_KEY) as RoomThemeId | null
    return stored && stored in ROOM_THEMES ? stored : DEFAULT_ROOM_THEME
  } catch {
    return DEFAULT_ROOM_THEME
  }
}

const WEATHERS: Weather[] = ['snow', 'sunny', 'rain', 'clear']
/** The chosen weather: one of the fixed ones, or 'live' for the weather at the user's rough location. */
type WeatherMode = Weather | 'live'
/** Only the choice is remembered, never the location. */
const WEATHER_KEY = 'lesenest/room-weather'
/** How often the live weather is refreshed while the room is open. */
const LIVE_REFRESH = 30 * 60_000

function loadWeatherMode(): WeatherMode {
  try {
    const stored = localStorage.getItem(WEATHER_KEY)
    return stored === 'live' || WEATHERS.includes(stored as Weather) ? (stored as WeatherMode) : 'snow'
  } catch {
    return 'snow'
  }
}

function saveWeatherMode(mode: WeatherMode): void {
  try { localStorage.setItem(WEATHER_KEY, mode) } catch { /* not stored */ }
}

interface Props {
  library: Library
  filter: ReadingStatus | 'all'
  onEditShelf: (id: string) => void
  onAddShelf: () => void
  onUnavailable: () => void
  /** The visitor walked out through the door. */
  onLeave: () => void
  /** Filters and the view switch: on phones the room fills the screen, so they move into its menu. */
  extras?: ReactNode
}

export function LibraryRoom({ library, filter, onEditShelf, onAddShelf, onUnavailable, onLeave, extras }: Props) {
  const { t } = useTranslation()
  // On phones the room fills the whole screen, so wiping never has to scroll the page past it.
  const immersive = useMediaQuery(SMALL_TOUCH_SCREEN)
  const touch = useMediaQuery(TOUCH_SCREEN)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hintSeen, setHintSeen] = useState(false)
  const mount = useRef<HTMLDivElement>(null)
  const scene = useRef<LibraryScene | null>(null)
  const [ready, setReady] = useState(false)
  const [hover, setHover] = useState<{ label: string; x: number; y: number } | null>(null)
  const [weatherMode, setWeatherMode] = useState<WeatherMode>(loadWeatherMode)
  /** The last fixed weather, shown until the live weather has arrived and when it fails. */
  const [manualWeather, setManualWeather] = useState<Weather>(() => {
    const mode = loadWeatherMode()
    return mode === 'live' ? 'snow' : mode
  })
  const [liveWeather, setLiveWeather] = useState<Weather | null>(null)
  const [weatherNote, setWeatherNote] = useState<'consent' | 'loading' | 'denied' | 'failed' | null>(null)
  const weather = weatherMode === 'live' && liveWeather ? liveWeather : manualWeather
  const [theme, setTheme] = useState<RoomThemeId>(loadTheme)
  const [held, setHeld] = useState<{ id: string; open: boolean } | null>(null)
  const [readLink, setReadLink] = useState<string | null>(null)
  const initialTheme = useRef(theme)
  const callbacks = useRef({ onEditShelf, onLeave, books: library.books })
  useEffect(() => {
    callbacks.current = { onEditShelf, onLeave, books: library.books }
  })

  useEffect(() => {
    let disposed = false
    let instance: LibraryScene | null = null
    ;(async () => {
      await document.fonts?.ready
      const { LibraryScene } = await import('../room/LibraryScene')
      if (disposed || !mount.current) return
      try {
        instance = new LibraryScene(mount.current, {
          onOpenBook: (id) => setHeld({ id, open: false }),
          onBookPresented: (id) => {
            setHeld((h) => (h?.id === id ? { id, open: true } : h))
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
        }, initialTheme.current)
        scene.current = instance
        setReady(true)
      } catch {
        onUnavailable()
      }
    })()
    return () => {
      disposed = true
      instance?.dispose()
      scene.current = null
    }
    // The scene lives as long as the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (ready) scene.current?.setDoorLabel(t('room.door'))
  }, [ready, t])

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
        faded: filter !== 'all' && book.status !== filter,
      })),
      library.shelves,
      labels,
    )
  }, [ready, library.books, library.shelves, labels, filter])

  const changeTheme = (id: RoomThemeId) => {
    setTheme(id)
    scene.current?.setTheme(id)
    try { localStorage.setItem(THEME_KEY, id) } catch { /* not stored */ }
  }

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

  const heldBook = held?.open ? library.books.find((b) => b.id === held.id) : undefined

  const chooseWeather = (value: string) => {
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
        className="room-canvas"
        aria-label={t('room.label')}
        role="application"
        onPointerDown={() => { setHintSeen(true); setMenuOpen(false) }}
      />
      {hover && (
        <div className="room-tooltip" style={{ left: hover.x, top: hover.y }}>{hover.label}</div>
      )}
      <div className="room-controls">
        <button type="button" className="room-menu-button" aria-expanded={menuOpen} aria-controls="room-menu" onClick={() => setMenuOpen((o) => !o)}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
          {menuOpen ? t('room.closeMenu') : t('room.menu')}
        </button>
        {document.fullscreenEnabled && !immersive && (
          <button type="button" className="room-fullscreen" onClick={toggleFullscreen}>
            {fullscreen ? t('room.exitFullscreen') : t('room.fullscreen')}
          </button>
        )}
      </div>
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
          <label className="room-shelf-select">
            <span className="sr-only">{t('room.theme')}</span>
            <select value={theme} onChange={(e) => changeTheme(e.target.value as RoomThemeId)}>
              {(Object.keys(ROOM_THEMES) as RoomThemeId[]).map((id) => <option key={id} value={id}>{t('room.theme')}: {t(`themes.${id}`)}</option>)}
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
          onAdded={() => {}}
          onRead={(url) => readBook(heldBook.id, url)}
        />
      )}
      {readLink && (
        <a className="button primary room-read-link" href={readLink} target="_blank" rel="noreferrer" onClick={() => setReadLink(null)}>
          {t('book.read')}
        </a>
      )}
      {weatherNote && (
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
      {(!immersive || (!hintSeen && !menuOpen)) && <p className="room-hint">{t(touch ? 'room.hintTouch' : 'room.hint')}</p>}
    </div>
  )
}
