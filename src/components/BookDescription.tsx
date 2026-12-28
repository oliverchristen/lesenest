import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { findGermanBlurb } from '../api/blurb'
import { knownBookText, loadBookText } from '../api/bookText'
import type { Description } from '../api/openLibrary'
import { TEXT_LANGUAGE, detectTextLanguage } from '../library/textLanguage'
import { canTranslate, translate } from '../library/translate'
import type { Book } from '../types'

/** Longer descriptions start folded in the dialog, so the actions stay in view. */
const FOLD_AFTER = 320

interface Props {
  book: Book
  /** undefined while loading, null when there is none. */
  description: Description | null | undefined
  /** Fold long texts behind «Read more». */
  fold: boolean
}

/**
 * The text about a book, only ever in the book's language. Open Library often only has an English one for a German
 * book; it is not shown, but the reader can have it translated by the browser, and for German books follow a link
 * to the publisher's German text. Where no catalogue has a text in the book's language, a short one written by an AI
 * stands in, marked as such.
 * Mount it with the book's id as key.
 */
export function BookDescription({ book, description, fold }: Props) {
  const { t, i18n } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const [germanBlurb, setGermanBlurb] = useState<string | null>(null)
  const [translatable, setTranslatable] = useState(false)
  const [translation, setTranslation] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle')

  // undefined while loading, null when there is none.
  const [aiText, setAiText] = useState<string | null | undefined>(() => knownBookText(book))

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

  const foreign = Boolean(description?.foreign)
  const missing = description === null || foreign

  useEffect(() => {
    if (!missing) return
    let current = true
    loadBookText(book)
      .catch(() => null)
      .then((found) => current && setAiText(found))
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, missing])
  const bookLanguage = TEXT_LANGUAGE[book.language ?? '']
  // A foreign text is only offered in translation when that makes it one in the book's language.
  const canOffer = !!source && source !== target && (!foreign || target === bookLanguage)

  useEffect(() => {
    if (!canOffer || !source) return
    let current = true
    void canTranslate(source, target).then((can) => current && setTranslatable(can))
    return () => {
      current = false
      setTranslatable(false)
      setTranslation(null)
      setState('idle')
    }
  }, [source, target, canOffer])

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

  const shown = translation ?? (missing ? aiText : text)
  const foldable = fold && !!shown && shown.length > FOLD_AFTER
  const byAi = missing && !translation && !!aiText
  const loading = description === undefined || (missing && !translation && aiText === undefined)
  const inBookLanguage = !!source && source === bookLanguage

  return (
    <div className="description">
      {loading && <p className="muted">{t('book.loadingDescription')}</p>}
      {description === null && aiText === null && <p className="muted">{t('book.noDescription')}</p>}
      {foreign && !translation && aiText === null && <p className="muted">{t('book.noDescriptionInLanguage')}</p>}
      {shown && <p lang={translation ? target : byAi ? bookLanguage : source} className={foldable && !expanded ? 'folded' : undefined}>{shown}</p>}
      {foldable && (
        <button type="button" className="link more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t('book.showLess') : t('book.showMore')}
        </button>
      )}
      {byAi && <p className="muted small">{t('book.textByAi')}</p>}
      {translation && <p className="muted small">{t('book.translatedOnDevice')}</p>}
      {!translation && description?.fromWork && !foreign && !inBookLanguage && <p className="muted small">{t('book.descriptionFromWork')}</p>}
      {state === 'failed' && <p className="muted small" role="alert">{t('book.translateFailed')}</p>}
      {((translatable && !(foreign && translation)) || germanBlurb) && (
        <div className="description-links">
          {translatable && !(foreign && translation) && (translation
            ? <button type="button" className="link more" onClick={() => setTranslation(null)}>{t('book.showOriginal')}</button>
            : <button type="button" className="link more" disabled={state === 'working'} onClick={() => void onTranslate()}>{state === 'working' ? t('book.translating') : t('book.translate')}</button>)}
          {germanBlurb && <a className="link more" href={germanBlurb} target="_blank" rel="noreferrer">{t('book.germanBlurb')}</a>}
        </div>
      )}
    </div>
  )
}
