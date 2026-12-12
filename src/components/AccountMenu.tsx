import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, Backend } from '../backend'
import type { SyncStatus } from '../library/useLibrary'

interface Props {
  backend: Backend
  account: Account | null
  syncStatus: SyncStatus
  onRetry: () => void
}

type Step = 'form' | 'sending' | 'sent' | 'failed'

/** Sign-in with an emailed link, and the sync state once signed in. */
export function AccountMenu({ backend, account, syncStatus, onRetry }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [step, setStep] = useState<Step>('form')
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.parentElement?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const send = async () => {
    setStep('sending')
    try {
      await backend.sendSignInLink(email.trim())
      setStep('sent')
    } catch {
      setStep('failed')
    }
  }

  const label = account ? t('account.signedInAs', { email: account.email ?? '' }) : t('account.signIn')

  return (
    <div className="account">
      <button type="button" className={`account-button sync-${account ? syncStatus : 'guest'}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
        </svg>
        {account && <span className="sync-dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="account-panel" ref={panel} role="dialog" aria-label={label}>
          {account ? (
            <>
              <p className="account-email">{label}</p>
              <p className="muted" role="status">{t(`account.sync.${syncStatus}`)}</p>
              {syncStatus === 'error' && <button type="button" onClick={onRetry}>{t('account.retry')}</button>}
              <button type="button" onClick={() => { void backend.signOut(); setOpen(false) }}>{t('account.signOut')}</button>
            </>
          ) : step === 'sent' ? (
            <p role="status">{t('account.linkSent', { email: email.trim() })}</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void send() }}>
              <h2>{t('account.signIn')}</h2>
              <p className="muted">{t('account.intro')}</p>
              <label>
                <span>{t('account.email')}</span>
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              {step === 'failed' && <p className="scanner-error" role="alert">{t('account.failed')}</p>}
              <button type="submit" className="primary" disabled={step === 'sending'}>{t('account.sendLink')}</button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
