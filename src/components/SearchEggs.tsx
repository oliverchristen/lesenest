import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Searching for «Lesenest» finds a book that is not in any catalogue: the story of the app itself. */
export function Chronicle() {
  const { t } = useTranslation()
  return (
    <article className="chronicle" aria-label={t('eggs.chronicle.label')}>
      <div className="chronicle-cover" aria-hidden="true">
        <span className="chronicle-cover-title">{t('eggs.chronicle.title')}</span>
        <span className="chronicle-cover-cat">🐈‍⬛</span>
      </div>
      <div className="chronicle-text">
        <p className="chronicle-label">{t('eggs.chronicle.label')}</p>
        <h2>{t('eggs.chronicle.title')}</h2>
        <p className="muted">{t('eggs.chronicle.author')}</p>
        <p>{t('eggs.chronicle.text')}</p>
      </div>
    </article>
  )
}

/** Strands of molten cheese, each with its own width, length and timing. */
const DRIPS = Array.from({ length: 14 }, (_, i) => ({
  left: 3 + i * 7 + ((i * 37) % 5),
  width: 10 + ((i * 53) % 14),
  length: 18 + ((i * 29) % 34),
  delay: ((i * 41) % 9) / 10,
}))

/** Searching for «Fondue»: molten cheese runs down over the results for a moment. */
export function FondueDrips() {
  const [done, setDone] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setDone(true), 4200)
    return () => clearTimeout(timer)
  }, [done])
  if (done) return null
  return (
    <div className="fondue" aria-hidden="true">
      <div className="fondue-pool" />
      {DRIPS.map((d, i) => (
        <span
          key={i}
          className="fondue-drip"
          style={{ left: `${d.left}%`, width: d.width, ['--drip' as string]: `${d.length}vh`, animationDelay: `${d.delay}s` }}
        />
      ))}
    </div>
  )
}
