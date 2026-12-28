import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, Backend } from '../backend'
import type { SyncStatus } from '../library/useLibrary'
import { deleteOwnCover } from '../cover/ownCovers'
import { accountKey, clearLocal, loadLocal } from '../storage/localStore'
import { forgetPushDevice } from '../series/push'
import { SeriesAlertSettings } from './SeriesAlertSettings'
import { clearPendingSignIn, loadPendingSignIn, normalizeSignInCode, savePendingSignIn } from '../account/pendingSignIn'

interface Props {
  backend: Backend
  account: Account | null
  syncStatus: SyncStatus
  onRetry: () => void
  aiSuggestionsOn: boolean
  /** Opens the consent dialog; AI suggestions start only after it. */
  onAiSuggestionsOn: () => void
  onAiSuggestionsOff: () => Promise<void>
}

type Step = 'form' | 'sending' | 'sent' | 'failed'
type CodeCheck = 'idle' | 'checking' | 'failed'
type Deletion = 'idle' | 'confirm' | 'deleting' | 'failed'

/** Sign-in with an emailed link or code, and the sync state once signed in. */
export function AccountMenu({ backend, account, syncStatus, onRetry, aiSuggestionsOn, onAiSuggestionsOn, onAiSuggestionsOff }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  // A sign-in email sent before the app was closed or reloaded: offer the code field again.
  const [pending] = useState(loadPendingSignIn)
  const [email, setEmail] = useState(pending?.email ?? '')
  const [step, setStep] = useState<Step>(pending ? 'sent' : 'form')
  const [code, setCode] = useState('')
  const [codeCheck, setCodeCheck] = useState<CodeCheck>('idle')
  const [deletion, setDeletion] = useState<Deletion>('idle')
  const [aiSwitch, setAiSwitch] = useState<'idle' | 'saving' | 'failed'>('idle')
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
      await backend.sendSignInLink(email.trim(), i18n.language)
      savePendingSignIn(email.trim())
      setCode('')
      setCodeCheck('idle')
      setStep('sent')
    } catch {
      setStep('failed')
    }
  }

  const verify = async () => {
    const digits = normalizeSignInCode(code)
    if (!digits) {
      setCodeCheck('failed')
      return
    }
    setCodeCheck('checking')
    try {
      await backend.verifySignInCode(email.trim(), digits)
      // The account change listener switches the panel to the signed-in view.
      clearPendingSignIn()
      setCode('')
      setCodeCheck('idle')
      setStep('form')
    } catch {
      setCodeCheck('failed')
    }
  }

  const startOver = () => {
    clearPendingSignIn()
    setCode('')
    setCodeCheck('idle')
    setStep('form')
  }

  const deleteAccount = async () => {
    if (!account) return
    setDeletion('deleting')
    try {
      await forgetPushDevice(backend)
      await backend.deleteAccount()
      const photos = loadLocal(accountKey(account.id)).books.flatMap((b) => b.ownCover ?? [])
      await Promise.all(photos.map(deleteOwnCover))
      clearLocal(accountKey(account.id))
      setDeletion('idle')
      setOpen(false)
    } catch {
      setDeletion('failed')
    }
  }

  const switchAiOff = async () => {
    setAiSwitch('saving')
    try {
      await onAiSuggestionsOff()
      setAiSwitch('idle')
    } catch {
      setAiSwitch('failed')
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
              <div className="account-ai">
                <p><strong>{t('forYou.settings.title')}</strong> {t(aiSuggestionsOn ? 'forYou.settings.on' : 'forYou.settings.off')}</p>
                {aiSwitch === 'failed' && <p className="scanner-error" role="alert">{t('forYou.settings.failed')}</p>}
                {aiSuggestionsOn
                  ? <button type="button" disabled={aiSwitch === 'saving'} onClick={() => void switchAiOff()}>{t('forYou.settings.switchOff')}</button>
                  : <button type="button" onClick={() => { setOpen(false); onAiSuggestionsOn() }}>{t('forYou.settings.switchOn')}</button>}
              </div>
              <SeriesAlertSettings backend={backend} account={account} />
              {/* Push messages belong to the account: a signed-out device no longer gets them. */}
              <button type="button" onClick={() => { void forgetPushDevice(backend).finally(() => backend.signOut()); setOpen(false) }}>{t('account.signOut')}</button>
              {deletion === 'idle' ? (
                <button type="button" className="link-danger" onClick={() => setDeletion('confirm')}>{t('account.delete')}</button>
              ) : (
                <div className="account-delete" role="alertdialog" aria-label={t('account.delete')}>
                  <p>{t('account.deleteWarning')}</p>
                  {deletion === 'failed' && <p className="scanner-error" role="alert">{t('account.deleteFailed')}</p>}
                  <div className="account-delete-buttons">
                    <button type="button" onClick={() => setDeletion('idle')} disabled={deletion === 'deleting'}>{t('account.cancel')}</button>
                    <button type="button" className="danger" onClick={() => void deleteAccount()} disabled={deletion === 'deleting'}>{t('account.deleteConfirm')}</button>
                  </div>
                </div>
              )}
            </>
          ) : step === 'sent' ? (
            <form onSubmit={(e) => { e.preventDefault(); void verify() }}>
              <h2>{t('account.signIn')}</h2>
              <p role="status">{t('account.linkSent', { email: email.trim() })}</p>
              <label>
                <span>{t('account.code')}</span>
                <input
                  className="account-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  required
                  value={code}
                  onChange={(e) => { setCode(e.target.value); if (codeCheck === 'failed') setCodeCheck('idle') }}
                />
              </label>
              {codeCheck === 'failed' && <p className="scanner-error" role="alert">{t('account.codeFailed')}</p>}
              <button type="submit" className="primary" disabled={codeCheck === 'checking'}>{t('account.verifyCode')}</button>
              <button type="button" className="link-button" onClick={startOver}>{t('account.otherEmail')}</button>
            </form>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void send() }}>
              <h2>{t('account.signIn')}</h2>
              <p className="account-benefits-title">{t('account.benefitsTitle')}</p>
              <ul className="account-benefits">
                {(['sync', 'aiCover', 'aiSuggestions', 'series'] as const).map((key) => <li key={key}>{t(`account.benefits.${key}`)}</li>)}
              </ul>
              <p className="muted">{t('account.noPassword')}</p>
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
