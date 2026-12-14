import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Library } from '../library/useLibrary'
import type { SuggestionsState } from '../suggestions/useSuggestions'
import type { Book } from '../types'
import { Cover } from './Cover'
import { TASTE_GOAL } from '../onboarding/guide'
import { workKey } from '../suggestions/taste'
import { prefetchDescriptions } from '../api/openLibrary'

interface Props {
  suggestions: SuggestionsState
  library: Library
  onOpen: (book: Book) => void
  onAdd: (book: Book) => void
  /** Shown to signed-in readers with enough books who have not answered the AI offer yet. */
  onOfferAi?: () => void
  /** Dismisses a suggestion for good, and takes that back. */
  onDismiss?: (book: Book) => void
  onUndoDismiss?: (key: string) => void
}

/** How long «Undo» stays after a dismissal. */
const UNDO_MS = 6000

/** The «For you» row on the start page: suggestions with cover and «Add», AI reasons where switched on. */
export function ForYou({ suggestions, library, onOpen, onAdd, onOfferAi, onDismiss, onUndoDismiss }: Props) {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState<{ key: string; title: string } | null>(null)
  useEffect(() => {
    if (!dismissed) return
    const id = window.setTimeout(() => setDismissed(null), UNDO_MS)
    return () => window.clearTimeout(id)
  }, [dismissed])
  const dismiss = (book: Book) => {
    onDismiss?.(book)
    setDismissed({ key: workKey(book), title: book.title })
  }
  // A suggestion taken into the library leaves the row.
  const items = suggestions.items.filter((s) => !library.has(s.book.id))
  const itemIds = items.map((s) => s.book.id).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => prefetchDescriptions(items.slice(0, 6).map((s) => s.book)), [itemIds])
  if (suggestions.status === 'error' && !items.length && !dismissed) return null

  return (
    <section className="book-row for-you" aria-busy={suggestions.status === 'loading'}>
      <h2>{t('forYou.title')}</h2>
      {suggestions.kind === 'classics' && (
        <p className="muted for-you-hint">
          {library.books.length < TASTE_GOAL ? t('forYou.lockedHint', { count: TASTE_GOAL - library.books.length }) : t('forYou.classicsHint')}
        </p>
      )}
      {suggestions.kind !== 'ai' && suggestions.ai === 'limit' && <p className="muted for-you-hint">{t('forYou.aiLimit')}</p>}
      {suggestions.kind !== 'ai' && suggestions.ai === 'loading' && <p className="muted for-you-hint" role="status">{t('forYou.aiLoading')}</p>}
      {suggestions.kind !== 'ai' && suggestions.ai === 'error' && <p className="muted for-you-hint">{t('forYou.aiError')}</p>}
      <div className="row-scroll">
        {onOfferAi && (
          <button type="button" className="for-you-offer" onClick={onOfferAi}>
            <span className="for-you-offer-icon" aria-hidden="true">✨</span>
            <strong>{t('forYou.offer.title')}</strong>
            <span>{t('forYou.offer.text')}</span>
          </button>
        )}
        {suggestions.status === 'loading' && !items.length
          ? Array.from({ length: 5 }, (_, i) => <div key={i} className="for-you-item for-you-placeholder" aria-hidden="true"><div className="cover" /></div>)
          : items.map(({ book, reason }) => (
            <div key={book.id} className="for-you-item">
              {onDismiss && (
                <button type="button" className="for-you-dismiss" onClick={() => dismiss(book)} aria-label={t('forYou.dismiss', { title: book.title })} title={t('forYou.dismissShort')}>×</button>
              )}
              <button type="button" className="row-item" onClick={() => onOpen(book)} title={book.title}>
                <Cover book={book} />
                <span className="row-title">{book.title}</span>
                <span className="row-author">{book.authors[0] ?? ''}</span>
              </button>
              {reason && <p className="for-you-reason">{reason}</p>}
              <button type="button" className="primary for-you-add" onClick={() => onAdd(book)}>{t('book.add')}</button>
            </div>
          ))}
      </div>
      {dismissed && (
        <div className="toast for-you-undo" role="status">
          {t('forYou.dismissed', { title: dismissed.title })}{' '}
          {onUndoDismiss && (
            <button type="button" className="link" onClick={() => { onUndoDismiss(dismissed.key); setDismissed(null) }}>{t('forYou.undo')}</button>
          )}
        </div>
      )}
      {suggestions.status === 'loading' && <p className="sr-only" role="status">{t('forYou.loading')}</p>}
    </section>
  )
}
