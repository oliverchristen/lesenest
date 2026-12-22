import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { BADGES, earnedFor, progress, type Badge, type BadgeId, type Feats } from '../achievements/badges'
import { DECOR, MILESTONES } from '../onboarding/guide'
import type { LibraryBook } from '../types'

const DECOR_ICONS: Record<(typeof DECOR)[number], string> = {
  globe: '🌐', lights: '💡', clock: '🕰️', armchair: '🛋️', ladder: '🪜', chandelier: '🕯️', gallery: '🏛️',
}

interface DialogProps {
  books: LibraryBook[]
  feats: Feats
  earned: Set<BadgeId>
  /** The book or series each badge was given for, as remembered when it was earned. */
  reasons: Partial<Record<BadgeId, string>>
  /** Shows a badge's reward or a piece of decoration in the room; missing outside the room. */
  onShow?: (what: { badge: BadgeId } | { decor: number }) => void
  onClose: () => void
}

/** All badges: earned ones, what is still missing for the others, and «?» for hidden ones not found yet. */
export function BadgesDialog({ books, feats, earned, reasons, onShow, onClose }: DialogProps) {
  const { t } = useTranslation()
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => titleRef.current?.focus(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const next = MILESTONES.findIndex((m) => books.length < m)
  const item = (badge: Badge) => {
    const has = earned.has(badge.id)
    const secret = badge.hidden && !has
    const count = progress(badge.id, books, feats)
    return (
      <li key={badge.id} className={`badge-item ${has ? 'earned' : ''}`}>
        <span className="badge-icon" aria-hidden="true">{secret ? '?' : badge.icon}</span>
        <span className="badge-text">
          <strong>{secret ? t('badges.secretName') : t(`badges.${badge.id}.name`)}</strong>
          <span>
            {has ? t(`badges.${badge.id}.done`) : secret ? t('badges.secretHint') : t(`badges.${badge.id}.todo`, { count: badge.goal - count })}
          </span>
          {has && (reasons[badge.id] ?? earnedFor(badge.id, books, feats)) && (
            <span className="badge-because">{t('badges.because', { title: reasons[badge.id] ?? earnedFor(badge.id, books, feats) })}</span>
          )}
          <span className="badge-reward">
            {has ? t('badges.earnedReward', { reward: t(`badges.${badge.id}.reward`) }) : secret ? t('badges.secretReward') : t('badges.openReward', { reward: t(`badges.${badge.id}.reward`) })}
            {has && onShow && <> <button type="button" className="link" onClick={() => onShow({ badge: badge.id })}>{t('badges.show')}</button></>}
          </span>
          {!has && !secret && badge.goal > 1 && (
            <span className="badge-progress" role="progressbar" aria-valuemin={0} aria-valuemax={badge.goal} aria-valuenow={count} aria-label={t(`badges.${badge.id}.name`)}>
              <span style={{ width: `${(count / badge.goal) * 100}%` }} />
            </span>
          )}
        </span>
      </li>
    )
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="detail badges-dialog" role="dialog" aria-modal="true" aria-labelledby="badges-title">
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')} title={t('book.close')}>×</button>
        <h2 id="badges-title" ref={titleRef} tabIndex={-1}>{t('badges.title')}</h2>
        <p className="muted">
          {next >= 0
            ? t('badges.nextDecor', { count: MILESTONES[next] - books.length, at: MILESTONES[next], decor: t(`badges.decor.${DECOR[next]}`) })
            : t('badges.allDecor')}
        </p>
        <ul className="badge-list">{BADGES.filter((b) => !b.hidden).map(item)}</ul>
        <h3>{t('badges.hiddenTitle', { found: BADGES.filter((b) => b.hidden && earned.has(b.id)).length, total: BADGES.filter((b) => b.hidden).length })}</h3>
        <ul className="badge-list">{BADGES.filter((b) => b.hidden).map(item)}</ul>
        <h3>{t('badges.milestonesTitle')}</h3>
        <ul className="badge-list">
          {MILESTONES.map((at, i) => {
            const has = books.length >= at
            const decor = DECOR[i]
            return (
              <li key={at} className={`badge-item ${has ? 'earned' : ''}`}>
                <span className="badge-icon" aria-hidden="true">{DECOR_ICONS[decor]}</span>
                <span className="badge-text">
                  <strong>{t('badges.milestoneName', { count: at })}</strong>
                  {!has && <span>{t('badges.milestoneTodo', { count: at - books.length })}</span>}
                  <span className="badge-reward">
                    {t(has ? 'badges.earnedReward' : 'badges.openReward', { reward: t(`badges.decorReward.${decor}`) })}
                    {has && onShow && <> <button type="button" className="link" onClick={() => onShow({ decor: i })}>{t('badges.show')}</button></>}
                  </span>
                  {!has && (
                    <span className="badge-progress" role="progressbar" aria-valuemin={0} aria-valuemax={at} aria-valuenow={books.length} aria-label={t('badges.milestoneName', { count: at })}>
                      <span style={{ width: `${(books.length / at) * 100}%` }} />
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

interface CardProps {
  id: BadgeId
  /** The book or series it was given for, if one book earns it. */
  reason?: string
  inRoom: boolean
  onShow: () => void
  onDismiss: () => void
}

/** The note for a badge just earned, in the place of the guide's card. */
export function BadgeCard({ id, reason, inRoom, onShow, onDismiss }: CardProps) {
  const { t } = useTranslation()
  const badge = BADGES.find((b) => b.id === id)!
  return (
    <div className="guide-card guide-celebrate" role="status">
      <span className="guide-badge" aria-hidden="true">{badge.icon}</span>
      <h2>{t(badge.hidden ? 'badges.newSecret' : 'badges.new', { name: t(`badges.${id}.name`) })}</h2>
      <p>{t(`badges.${id}.done`)}</p>
      {reason && <p className="badge-because">{t('badges.because', { title: reason })}</p>}
      <p className="badge-reward">{t('badges.earnedReward', { reward: t(`badges.${id}.reward`) })}</p>
      <div className="guide-actions">
        <button type="button" className="primary" onClick={onShow}>{t(inRoom ? 'badges.showReward' : 'badges.showAll')}</button>
        <button type="button" onClick={onDismiss}>{t('guide.ok')}</button>
      </div>
    </div>
  )
}
