import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const STEPS = ['welcome', 'search', 'scan', 'shelf', 'room'] as const
type Step = (typeof STEPS)[number]

interface Props {
  onClose: () => void
  /** Runs a real example search, so the tour ends in the app itself. */
  onDemo: () => void
}

/** Welcome tour shown on the first visit: what Lesenest does, each step with a small animated demo. */
export function Welcome({ onClose, onDemo }: Props) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const step = STEPS[index]
  const last = index === STEPS.length - 1
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Each step is announced and read from its title on.
  useEffect(() => titleRef.current?.focus(), [index])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, STEPS.length - 1))
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay welcome-overlay">
      <div className="detail welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <button type="button" className="close" onClick={onClose} aria-label={t('intro.skip')} title={t('intro.skip')}>×</button>
        <div className={`welcome-demo demo-${step}`} key={step} aria-hidden="true">
          <Demo step={step} />
        </div>
        <h2 id="welcome-title" ref={titleRef} tabIndex={-1}>{t(`intro.${step}.title`)}</h2>
        <p className="welcome-text">{t(`intro.${step}.text`)}</p>

        <div className="welcome-dots" role="group" aria-label={t('intro.progress', { step: index + 1, count: STEPS.length })}>
          {STEPS.map((s, i) => (
            <button key={s} type="button" className={i === index ? 'active' : ''} aria-current={i === index ? 'step' : undefined}
              aria-label={t(`intro.${s}.title`)} onClick={() => setIndex(i)} />
          ))}
        </div>

        <div className="welcome-buttons">
          {index > 0
            ? <button type="button" onClick={() => setIndex(index - 1)}>{t('intro.back')}</button>
            : <button type="button" className="link" onClick={onClose}>{t('intro.skip')}</button>}
          {last ? (
            <span className="welcome-finish">
              <button type="button" onClick={onDemo}>{t('intro.demo')}</button>
              <button type="button" className="primary" onClick={onClose}>{t('intro.start')}</button>
            </span>
          ) : (
            <button type="button" className="primary" onClick={() => setIndex(index + 1)}>{t('intro.next')}</button>
          )}
        </div>
      </div>
    </div>
  )
}

const BOOK_COLORS = ['#d9643a', '#1f6f78', '#e3b04b', '#5a2e4f', '#4f8a5c', '#7a9e4f', '#b0402a']

function Demo({ step }: { step: Step }) {
  switch (step) {
    case 'welcome':
      return (
        <svg viewBox="0 0 320 170">
          <circle cx="160" cy="92" r="70" fill="#ffd27a" opacity=".35" />
          {/* open book with pages turning */}
          <path d="M70 128 q45 -18 90 0 v-78 q-45 -18 -90 0 z" fill="#fffaf0" stroke="#3a2a3f" strokeWidth="3" strokeLinejoin="round" />
          <path d="M250 128 q-45 -18 -90 0 v-78 q45 -18 90 0 z" fill="#fffaf0" stroke="#3a2a3f" strokeWidth="3" strokeLinejoin="round" />
          <path className="demo-page" d="M160 50 q35 -14 70 0 v78 q-35 -14 -70 0 z" fill="#f3e6d0" stroke="#3a2a3f" strokeWidth="2" />
          <path d="M84 70 h56 M84 84 h50 M84 98 h56 M180 70 h56 M180 84 h44 M180 98 h56" stroke="#7b6672" strokeWidth="3" strokeLinecap="round" />
          <path d="M70 128 q45 -10 90 6 q45 -16 90 -6 v10 q-45 -10 -90 6 q-45 -16 -90 -6 z" fill="#5a2e4f" />
          <g className="demo-sparkles">
            <path d="M58 40 l2.4 6.6 l6.6 2.4 l-6.6 2.4 l-2.4 6.6 l-2.4 -6.6 l-6.6 -2.4 l6.6 -2.4 z" fill="#e3b04b" />
            <path d="M262 30 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 z" fill="#d9643a" />
            <path d="M280 104 l1.6 4.4 l4.4 1.6 l-4.4 1.6 l-1.6 4.4 l-1.6 -4.4 l-4.4 -1.6 l4.4 -1.6 z" fill="#1f6f78" />
          </g>
        </svg>
      )
    case 'search':
      return (
        <svg viewBox="0 0 320 170">
          <rect x="20" y="14" width="280" height="36" rx="12" fill="#fffaf0" stroke="#3a2a3f" strokeWidth="2.5" />
          <clipPath id="demo-typing"><rect className="demo-typing" x="34" y="20" width="50" height="26" /></clipPath>
          <text x="36" y="39" fontSize="17" fontWeight="700" fill="#3a2a3f" clipPath="url(#demo-typing)">Heidi</text>
          <rect className="demo-caret" x="36" y="22" width="2.5" height="22" fill="#d9643a" />
          <rect x="236" y="19" width="58" height="26" rx="9" fill="#d9643a" />
          <text x="265" y="37" fontSize="12" fontWeight="800" fill="#fff" textAnchor="middle">🔍</text>
          {[0, 1, 2].map((i) => (
            <g key={i} className="demo-result" style={{ animationDelay: `${i * 0.15}s` }}>
              <rect x="20" y={62 + i * 34} width="280" height="28" rx="9" fill="#fffaf0" stroke="#3a2a3f" strokeWidth="1.5" />
              <rect x="28" y={66 + i * 34} width="15" height="20" rx="2" fill={BOOK_COLORS[i]} />
              <rect x="52" y={70 + i * 34} width={120 - i * 18} height="5" rx="2.5" fill="#3a2a3f" />
              <rect x="52" y={79 + i * 34} width={70 - i * 8} height="4" rx="2" fill="#7b6672" />
              {i !== 1 && <rect x="190" y={69 + i * 34} width="44" height="14" rx="7" fill="#4f8a5c" />}
              <rect x="244" y={67 + i * 34} width="48" height="18" rx="7" fill="#d9643a" />
            </g>
          ))}
        </svg>
      )
    case 'scan':
      return (
        <svg viewBox="0 0 320 170">
          <rect x="105" y="12" width="110" height="148" rx="6" fill="#1f6f78" stroke="#3a2a3f" strokeWidth="3" />
          <rect x="120" y="98" width="80" height="48" rx="3" fill="#fff" />
          {Array.from({ length: 18 }, (_, i) => (
            <rect key={i} x={126 + i * 3.8} y="104" width={i % 3 === 0 ? 2.4 : 1.3} height="32" fill="#2b1d14" />
          ))}
          <path d="M95 88 v-10 h12 M225 88 v-10 h-12 M95 146 v10 h12 M225 146 v10 h-12" fill="none" stroke="#fffaf0" strokeWidth="4" strokeLinecap="round" />
          <rect className="demo-scanline" x="98" y="96" width="124" height="3" rx="1.5" fill="#d9643a" />
          <g className="demo-found">
            <circle cx="250" cy="44" r="20" fill="#4f8a5c" stroke="#3a2a3f" strokeWidth="2.5" />
            <path d="M240 44 l7 7 l13 -14" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <rect x="125" y="30" width="70" height="8" rx="4" fill="#fffaf0" opacity=".85" />
          <rect x="135" y="46" width="50" height="6" rx="3" fill="#fffaf0" opacity=".6" />
        </svg>
      )
    case 'shelf':
      return (
        <svg viewBox="0 0 320 170">
          <rect x="30" y="20" width="260" height="140" rx="10" fill="#8a5a3b" />
          <rect x="44" y="34" width="232" height="52" rx="4" fill="#5e3a26" />
          <rect x="44" y="98" width="232" height="52" rx="4" fill="#5e3a26" />
          <rect x="40" y="84" width="240" height="8" rx="2" fill="#b07a4f" />
          <rect x="40" y="148" width="240" height="8" rx="2" fill="#b07a4f" />
          {[0, 1, 2, 3, 4].map((i) => <rect key={`a${i}`} x={52 + i * 17} y={44 + (i % 2) * 4} width="14" height={40 - (i % 2) * 4} rx="2" fill={BOOK_COLORS[i]} />)}
          {[0, 1, 2, 3].map((i) => <rect key={`b${i}`} x={52 + i * 17} y={108 + (i % 3) * 3} width="14" height={40 - (i % 3) * 3} rx="2" fill={BOOK_COLORS[(i + 3) % 7]} />)}
          <rect x="196" y="22" width="64" height="14" rx="4" fill="#e3b04b" />
          <g className="demo-flying-book">
            <rect x="0" y="0" width="16" height="40" rx="2" fill="#d9643a" stroke="#3a2a3f" strokeWidth="1.5" />
            <rect x="3" y="8" width="10" height="3" rx="1" fill="#fffaf0" />
          </g>
          <g className="demo-sparkles">
            <path d="M150 104 l1.6 4.4 l4.4 1.6 l-4.4 1.6 l-1.6 4.4 l-1.6 -4.4 l-4.4 -1.6 l4.4 -1.6 z" fill="#e3b04b" />
          </g>
        </svg>
      )
    case 'room':
      return (
        <svg viewBox="0 0 320 170">
          {/* corridor in perspective, shelves on both sides, a lamp and the reading table */}
          <rect x="0" y="0" width="320" height="170" rx="14" fill="#34456b" />
          <path d="M0 0 L130 58 V112 L0 170 Z" fill="#8a5a3b" />
          <path d="M320 0 L190 58 V112 L320 170 Z" fill="#8a5a3b" />
          <rect x="130" y="58" width="60" height="54" fill="#1f4f63" />
          <circle cx="160" cy="76" r="7" fill="#fff4d6" />
          <path d="M0 170 L130 112 H190 L320 170 Z" fill="#b07a4f" />
          {[0, 1, 2].map((row) => (
            <g key={row}>
              {Array.from({ length: 7 }, (_, i) => {
                const x = 8 + i * 15
                const top = 20 + row * 44 + x * 0.42
                return <rect key={`l${i}`} x={x} y={top} width="10" height={30 - i * 1.6} fill={BOOK_COLORS[(i + row) % 7]} />
              })}
              {Array.from({ length: 7 }, (_, i) => {
                const x = 302 - i * 15
                const top = 20 + row * 44 + (320 - x) * 0.42
                return <rect key={`r${i}`} x={x} y={top} width="10" height={30 - i * 1.6} fill={BOOK_COLORS[(i + row + 3) % 7]} />
              })}
            </g>
          ))}
          <circle className="demo-glow" cx="160" cy="30" r="40" fill="#ffd27a" opacity=".3" />
          <path d="M150 14 h20 l6 14 h-32 z" fill="#d9643a" stroke="#2b1d14" strokeWidth="2" />
          <ellipse cx="160" cy="146" rx="52" ry="12" fill="#7a4527" stroke="#2b1d14" strokeWidth="2" />
          <g className="demo-open-book">
            <path d="M160 142 q-22 -8 -40 -2 v-20 q18 -6 40 2 z" fill="#fffaf0" stroke="#3a2a3f" strokeWidth="2" />
            <path d="M160 142 q22 -8 40 -2 v-20 q-18 -6 -40 2 z" fill="#fffaf0" stroke="#3a2a3f" strokeWidth="2" />
          </g>
          <g className="demo-cat">
            <ellipse cx="274" cy="60" rx="14" ry="8" fill="#2b1d14" />
            <circle cx="262" cy="52" r="8" fill="#2b1d14" />
            <path d="M256 46 l1 -8 l5 5 z M266 46 l2 -8 l3 6 z" fill="#2b1d14" />
            <circle cx="259" cy="52" r="1.6" fill="#e3b04b" />
            <circle cx="265" cy="52" r="1.6" fill="#e3b04b" />
          </g>
        </svg>
      )
  }
}
