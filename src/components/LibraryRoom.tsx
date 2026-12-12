import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Library } from '../library/useLibrary'
import type { ReadingStatus } from '../types'
import { BookDetail } from './BookDetail'
import { colorFor } from '../library/colors'
import { languageCode } from '../library/languages'
import { shelfLabel } from '../library/labels'
import type { LibraryScene, Weather } from '../room/LibraryScene'
import { DEFAULT_ROOM_THEME, ROOM_THEMES, type RoomThemeId } from '../room/themes'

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

interface Props {
  library: Library
  filter: ReadingStatus | 'all'
  onEditShelf: (id: string) => void
  onAddShelf: () => void
  onUnavailable: () => void
  /** The visitor walked out through the door. */
  onLeave: () => void
}

export function LibraryRoom({ library, filter, onEditShelf, onAddShelf, onUnavailable, onLeave }: Props) {
  const { t } = useTranslation()
  const mount = useRef<HTMLDivElement>(null)
  const scene = useRef<LibraryScene | null>(null)
  const [ready, setReady] = useState(false)
  const [hover, setHover] = useState<{ label: string; x: number; y: number } | null>(null)
  const [weather, setWeather] = useState<Weather>('snow')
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

  const nextWeather = () => {
    const next = WEATHERS[(WEATHERS.indexOf(weather) + 1) % WEATHERS.length]
    setWeather(next)
    scene.current?.setWeather(next)
  }

  return (
    <div ref={room} className="room">
      <div ref={mount} className="room-canvas" aria-label={t('room.label')} role="application" />
      {hover && (
        <div className="room-tooltip" style={{ left: hover.x, top: hover.y }}>{hover.label}</div>
      )}
      <div className="room-controls">
        <button type="button" onClick={() => scene.current?.goToEntrance()}>{t('room.entrance')}</button>
        <label className="room-shelf-select">
          <span className="sr-only">{t('room.goToShelf')}</span>
          <select value="" onChange={(e) => { if (e.target.value) scene.current?.goToShelf(e.target.value) }}>
            <option value="">{t('room.goToShelf')}</option>
            {library.shelves.map((s) => <option key={s.id} value={s.id}>{labels.get(s.id)}</option>)}
          </select>
        </label>
        <button type="button" onClick={nextWeather}>{t('room.weather')}: {t(`weather.${weather}`)}</button>
        <button type="button" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); onAddShelf() }}>+ {t('library.addShelf')}</button>
        <label className="room-shelf-select">
          <span className="sr-only">{t('room.theme')}</span>
          <select value={theme} onChange={(e) => changeTheme(e.target.value as RoomThemeId)}>
            {(Object.keys(ROOM_THEMES) as RoomThemeId[]).map((id) => <option key={id} value={id}>{t('room.theme')}: {t(`themes.${id}`)}</option>)}
          </select>
        </label>
        {document.fullscreenEnabled && (
          <button type="button" className="room-fullscreen" onClick={toggleFullscreen}>
            {fullscreen ? t('room.exitFullscreen') : t('room.fullscreen')}
          </button>
        )}
      </div>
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
      <p className="room-hint">{t('room.hint')}</p>
    </div>
  )
}
