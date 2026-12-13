import { useState } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  rating: number | undefined
  /** null takes the rating away. */
  onRate: (rating: number | null) => void
}

const STARS = [1, 2, 3, 4, 5]

/** The reader's own one to five stars. Tapping the given rating again takes it away. */
export function StarRating({ rating, onRate }: Props) {
  const { t } = useTranslation()
  const [hover, setHover] = useState<number | null>(null)
  const shown = hover ?? rating ?? 0
  return (
    <fieldset className="star-rating">
      <legend>{t('rating.label')}</legend>
      <div className="stars" onPointerLeave={() => setHover(null)}>
        {STARS.map((n) => (
          <button
            key={n}
            type="button"
            className={`star ${n <= shown ? 'on' : ''}`}
            aria-pressed={rating === n}
            aria-label={t('rating.stars', { count: n })}
            title={rating === n ? t('rating.clear') : t('rating.stars', { count: n })}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(n)}
            onClick={() => onRate(rating === n ? null : n)}
          >
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
              <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" />
            </svg>
          </button>
        ))}
        {rating && <span className="rating-text">{t(`rating.word${rating}`)}</span>}
      </div>
    </fieldset>
  )
}
