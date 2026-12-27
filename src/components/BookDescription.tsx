import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { findGermanBlurb } from '../api/blurb'
import type { Description } from '../api/openLibrary'
import { detectTextLanguage } from '../library/textLanguage'
import { canTranslate, translate } from '../library/translate'
import type { Book } from '../types'

/** Longer descriptions start folded in the dialog, so the actions stay in view. */
const FOLD_AFTER = 320

/** Book languages (MARC codes) as the codes the text detection uses. */
const TEXT_LANGUAGE: Record<string, string> = { ger: 'de', eng: 'en', fre: 'fr', ita: 'it' }

interface Props {
  book: Book
  /** undefined while loading, null when there is none. */
  description: Description | null | undefined
  /** Fold long texts behind «Read more». */
  fold: boolean
}

/**
 * The text about a book. Open Library often only has an English one; then the reader can have it translated
 * by the browser, and for German books follow a link to the publisher's German text.
 * Mount it with the book's id as key.
 */
export function BookDescription({ book, description, fold }: Props) {
  const { t, i18n } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const [germanBlurb, setGermanBlurb] = useState<string | null>(null)
  const [translatable, setTranslatable] = useState(false)
  const [translation, setTranslation] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle')

  const text = description?.text
  const source = text ? detectTextLanguage(text) : undefined
  // Browsers do not translate into Romansh; most of its readers know German.
  const target = i18n.language === 'rm' ? 'de' : i18n.language
  const wantsGerman = book.language === 'ger' && description !== undefined && source !== 'de'

  useEffect(() => {
    if (!wantsGerman) return
    const abort = new AbortController()
    findGermanBlurb(book, abort.signal)
      .then((link) => !abort.signal.aborted && setGermanBlurb(link))
      .catch(() => undefined)
    return () => abort.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, wantsGerman])

  useEffect(() => {
    if (!source || source === target) return
    let current = true
    void canTranslate(source, target).then((can) => current && setTranslatable(can))
    return () => {
      current = false
      setTranslatable(false)
      setTranslation(null)
      setState('idle')
    }
  }, [source, target])

  const onTranslate = async () => {
    if (!text || !source) return
    setState('working')
    try {
      setTranslation(await translate(text, source, target))
      setState('idle')
    } catch {
      setState('failed')
    }
  }

  const shown = translation ?? text
  const foldable = fold && !!shown && shown.length > FOLD_AFTER
  const inBookLanguage = !!source && source === TEXT_LANGUAGE[book.language ?? '']

  return (
    <div className="description">
      {description === undefined && <p className="muted">{t('book.loadingDescription')}</p>}
      {description === null && <p className="muted">{t('book.noDescription')}</p>}
      {shown && <p lang={translation ? target : source} className={foldable && !expanded ? 'folded' : undefined}>{shown}</p>}
      {foldable && (
        <button type="button" className="link more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t('book.showLess') : t('book.showMore')}
        </button>
      )}
      {translation && <p className="muted small">{t('book.translatedOnDevice')}</p>}
      {!translation && description?.fromWork && !inBookLanguage && <p className="muted small">{t('book.descriptionFromWork')}</p>}
      {state === 'failed' && <p className="muted small" role="alert">{t('book.translateFailed')}</p>}
      {(translatable || germanBlurb) && (
        <div className="description-links">
          {translatable && (translation
            ? <button type="button" className="link more" onClick={() => setTranslation(null)}>{t('book.showOriginal')}</button>
            : <button type="button" className="link more" disabled={state === 'working'} onClick={() => void onTranslate()}>{state === 'working' ? t('book.translating') : t('book.translate')}</button>)}
          {germanBlurb && <a className="link more" href={germanBlurb} target="_blank" rel="noreferrer">{t('book.germanBlurb')}</a>}
        </div>
      )}
    </div>
  )
}
