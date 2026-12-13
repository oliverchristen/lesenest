import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ImportedBook, Library } from '../library/useLibrary'
import { parseGoodreads, type GoodreadsEntry } from '../import/goodreads'
import { findInLibrary, isFromEntry, mapLimited, resolveEntry } from '../import/resolve'

interface Props {
  library: Library
  onClose: () => void
}

type Step =
  | { kind: 'intro'; error?: 'notGoodreads' | 'empty' }
  | { kind: 'working'; done: number; total: number }
  | { kind: 'done'; added: number; updated: number; notFound: number }

/** Catalogue look-ups at once; more makes Open Library slow down. */
const PARALLEL = 4

/** Moves a Goodreads library export into Lesenest: the file is read in the browser, the books looked up in the catalogues. */
export function GoodreadsImport({ library, onClose }: Props) {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>({ kind: 'intro' })
  const input = useRef<HTMLInputElement>(null)
  const running = useRef<AbortController | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => titleRef.current?.focus(), [])
  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const start = async (file: File) => {
    let entries: GoodreadsEntry[]
    try {
      entries = parseGoodreads(await file.text())
    } catch {
      setStep({ kind: 'intro', error: 'notGoodreads' })
      return
    }
    if (!entries.length) {
      setStep({ kind: 'intro', error: 'empty' })
      return
    }
    const controller = new AbortController()
    running.current = controller
    let done = 0
    setStep({ kind: 'working', done, total: entries.length })
    const books = library.books
    try {
      const imported = await mapLimited(entries, PARALLEL, async (entry): Promise<ImportedBook> => {
        const existing = findInLibrary(entry, books)
        const book = existing ?? await resolveEntry(entry, controller.signal)
        done += 1
        setStep({ kind: 'working', done, total: entries.length })
        const item: ImportedBook = { book, existingId: existing?.id, status: entry.status }
        if (entry.rating) item.rating = entry.rating
        if (entry.readAt) item.readAt = entry.readAt
        if (entry.addedAt) item.addedAt = entry.addedAt
        return item
      })
      if (controller.signal.aborted) return
      // The same book twice in the export (two editions found as one work) is added once.
      const seen = new Set<string>()
      const unique = imported.filter((i) => {
        const id = i.existingId ?? i.book.id
        if (seen.has(id)) return false
        seen.add(id)
        return true
      })
      library.importBooks(unique)
      const fresh = unique.filter((i) => !i.existingId)
      setStep({
        kind: 'done',
        added: fresh.length,
        updated: unique.length - fresh.length,
        notFound: fresh.filter((i) => isFromEntry(i.book)).length,
      })
    } catch {
      // Closed while working: nothing is added.
    } finally {
      running.current = null
    }
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget && step.kind !== 'working') onClose() }}>
      <div className="detail import-sheet" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')} title={t('book.close')}>×</button>
        <h2 id="import-title" ref={titleRef} tabIndex={-1}>{t('import.title')}</h2>

        {step.kind === 'intro' && (
          <>
            <ol className="import-steps">
              <li>{t('import.step1')} <a href="https://www.goodreads.com/review/import" target="_blank" rel="noreferrer">goodreads.com/review/import</a></li>
              <li>{t('import.step2')}</li>
              <li>{t('import.step3')}</li>
            </ol>
            <p className="muted small">{t('import.privacy')}</p>
            {step.error && <p className="import-error" role="alert">{t(`import.${step.error}`)}</p>}
            <input
              ref={input}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void start(file)
              }}
            />
            <button type="button" className="primary" onClick={() => input.current?.click()}>{t('import.choose')}</button>
          </>
        )}

        {step.kind === 'working' && (
          <div className="import-progress" role="status">
            <p>{t('import.working', { done: step.done, total: step.total })}</p>
            <progress max={step.total} value={step.done} />
            <p className="muted small">{t('import.workingHint')}</p>
          </div>
        )}

        {step.kind === 'done' && (
          <div className="import-done" role="status">
            <p>{t('import.added', { count: step.added })}</p>
            {step.updated > 0 && <p>{t('import.updated', { count: step.updated })}</p>}
            {step.notFound > 0 && <p className="muted small">{t('import.notFound', { count: step.notFound })}</p>}
            <button type="button" className="primary" onClick={onClose}>{t('import.finish')}</button>
          </div>
        )}
      </div>
    </div>
  )
}
