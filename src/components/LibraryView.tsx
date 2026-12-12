import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CATEGORIES } from '../library/categories'
import { shelfLabel } from '../library/labels'
import type { Library } from '../library/useLibrary'
import type { LibraryBook, ReadingStatus, Shelf } from '../types'
import { colorFor } from '../library/colors'
import { languageCode, languageName } from '../library/languages'
import { backendConfigured } from '../backend'
import { LibraryRoom } from './LibraryRoom'

const FILTERS: (ReadingStatus | 'all')[] = ['all', 'reading', 'wantToRead', 'read']

interface Props {
  library: Library
  onOpen: (book: LibraryBook) => void
  /** Leaves the library through the door of the 3D room. */
  onLeave: () => void
}

export function LibraryView({ library, onOpen, onLeave }: Props) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<ReadingStatus | 'all'>('all')
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [mode, setMode] = useState<'room' | 'list'>('room')
  const [roomUnavailable, setRoomUnavailable] = useState(false)

  const visible = (b: LibraryBook) => filter === 'all' || b.status === filter
  const unsorted = library.books.filter((b) => b.shelfId === null)

  const head = (
    <div className="library-head">
      <div className="chips" role="group">
      {FILTERS.map((f) => (
        <button key={f} type="button" className={`chip ${f !== 'all' ? `status-${f}` : ''} ${filter === f ? 'active' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
          {f === 'all' ? t('library.filterAll') : t(`status.${f}`)}
        </button>
      ))}
      </div>
      {!roomUnavailable && (
        <div className="view-toggle" role="group" aria-label={t('room.viewLabel')}>
          <button type="button" className={mode === 'room' ? 'active' : ''} aria-pressed={mode === 'room'} onClick={() => setMode('room')}>{t('room.view')}</button>
          <button type="button" className={mode === 'list' ? 'active' : ''} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>{t('room.list')}</button>
        </div>
      )}
    </div>
  )

  return (
    <section className="library">
      {head}

      {library.books.length === 0 && <p className="hint">{t('library.empty')}</p>}
      {roomUnavailable && <p className="preview-note">{t('room.unavailable')}</p>}

      {mode === 'room' && !roomUnavailable ? (
        <>
          <LibraryRoom
            library={library}
            filter={filter}
            onEditShelf={setEditing}
            onAddShelf={() => setEditing('new')}
            onUnavailable={() => setRoomUnavailable(true)}
            onLeave={onLeave}
            extras={head}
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
            <Board books={library.books.filter((b) => b.shelfId === shelf.id)} visible={visible} onOpen={onOpen} />
          </div>
        ))}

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
        <Board books={unsorted} visible={visible} onOpen={onOpen} />
      </div>

      </>
      )}

      <p className="storage-note">{t(library.syncStatus !== 'local' ? 'library.storageNoteAccount' : backendConfigured ? 'library.storageNoteGuest' : 'library.storageNote')}</p>
    </section>
  )
}

function Board({ books, visible, onOpen }: { books: LibraryBook[]; visible: (b: LibraryBook) => boolean; onOpen: (b: LibraryBook) => void }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="board">
      {books.length === 0 && <span className="board-empty">{t('library.emptyShelf')}</span>}
      {books.map((book) => (
        <button
          key={book.id}
          type="button"
          className={`spine ${visible(book) ? '' : 'faded'}`}
          style={{ background: colorFor(book.id), height: `${150 + (book.title.length % 5) * 8}px` }}
          onClick={() => onOpen(book)}
          title={`${book.title} – ${book.authors.join(', ')}${book.language ? ` (${languageName(book.language, i18n.language)})` : ''}`}
        >
          <span className="spine-title">{book.title}</span>
          {book.language && <span className="spine-lang">{languageCode(book.language)}</span>}
          {book.status !== 'none' && <span className={`ribbon status-${book.status}`} aria-label={t(`status.${book.status}`)} />}
        </button>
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
