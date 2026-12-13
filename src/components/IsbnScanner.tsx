import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createIsbnDetector } from '../scanner/detector'
import { toIsbn13 } from '../scanner/isbn'
import { frameOf, imageOf, jpegBase64, readCover } from '../cover/recognize'
import { CoverError, type CoverResult } from '../backend/types'

interface Props {
  onFound: (isbn: string) => void
  /** Title and author read from a photo of the front cover. */
  onCover: (query: string) => void
  /** True when a search for the query finds at least one book; checks a cover reading before it is used. */
  hasResults?: (query: string) => Promise<boolean>
  /** Reads a cover with the AI fallback; missing without an account. */
  readCoverWithAi?: (jpegBase64: string) => Promise<CoverResult>
  onClose: () => void
}

/** Set once the reader agreed that cover photos may go to the AI; removed when they switch it off. */
const AI_CONSENT_KEY = 'lesenest.coverAi'

function aiConsented(): boolean {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === 'yes'
  } catch {
    return false
  }
}

type Status = 'starting' | 'scanning' | 'denied' | 'unavailable'

/**
 * Reads the ISBN barcode on the back of a book from the camera.
 * Without a barcode, the front cover can be read instead: by the AI for signed-in readers who agreed to that,
 * otherwise on the device.
 */
export function IsbnScanner({ onFound, onCover, hasResults, readCoverWithAi, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const [aiAlways, setAiAlways] = useState(aiConsented)
  /** Why the AI could not read the last photo, when it was tried and failed. */
  const [aiFailed, setAiFailed] = useState<'aiLimit' | 'aiUnavailable' | null>(null)
  const [cover, setCover] = useState<'idle' | 'reading' | 'askAi' | 'nothing' | 'unsure' | 'ai' | 'aiNothing' | 'aiLimit' | 'aiUnavailable'>('idle')
  const [coverText, setCoverText] = useState('')
  /** What on-device recognition made of an unclear cover, offered as a search instead of run straight away. */
  const [coverGuess, setCoverGuess] = useState('')
  /** The last cover photo, kept for the AI fallback. */
  const photo = useRef<HTMLCanvasElement | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<Status>('starting')
  const found = useRef(onFound)
  useEffect(() => {
    found.current = onFound
  })

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unavailable')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      } catch (err) {
        setStatus((err as Error).name === 'NotAllowedError' ? 'denied' : 'unavailable')
        return
      }
      // Closed while the browser asked for permission: the cleanup ran before there was a stream to stop.
      const stopStream = () => stream?.getTracks().forEach((track) => track.stop())
      if (stopped || !video.current) {
        stopStream()
        return
      }
      video.current.srcObject = stream
      await video.current.play().catch(() => {})
      const detector = await createIsbnDetector().catch(() => null)
      if (stopped) return
      if (!detector) {
        stopStream()
        setStatus('unavailable')
        return
      }
      setStatus('scanning')
      // A single misread passes the checksum only rarely; requiring the same code twice rules it out.
      let last = ''
      const scan = async () => {
        if (stopped || !video.current) return
        try {
          const codes = await detector.detect(video.current)
          const isbn = codes.map((c) => toIsbn13(c.rawValue)).find((v): v is string => v !== null)
          if (isbn && isbn === last) {
            navigator.vibrate?.(60)
            found.current(isbn)
            return
          }
          last = isbn ?? last
        } catch {
          // The frame was not ready yet.
        }
        timer = window.setTimeout(scan, 180)
      }
      void scan()
    })()
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  /** Takes the photo, then reads it with the AI where the reader agreed to that, otherwise on the device. */
  const capture = async (image: () => Promise<HTMLCanvasElement>) => {
    setCover('reading')
    setAiFailed(null)
    try {
      photo.current = await image()
    } catch {
      setCoverText('')
      setCover('nothing')
      return
    }
    if (readCoverWithAi && aiAlways) void readWithAi()
    else if (readCoverWithAi) setCover('askAi')
    else void readOnDevice()
  }

  const readOnDevice = async () => {
    if (!photo.current) return
    setCover('reading')
    try {
      const reading = await readCover(photo.current, i18n.language)
      setCoverText(reading.text)
      setCoverGuess(reading.query)
      // Only a clearly read title is searched right away: a guess from drawn lettering would search for nonsense.
      // A reading that finds no book at all was misread: offer the AI instead of an empty result list.
      const sure = reading.query && reading.sure && (await (hasResults?.(reading.query) ?? Promise.resolve(true)).catch(() => true))
      if (sure) onCover(reading.query)
      else setCover(reading.query ? 'unsure' : 'nothing')
    } catch {
      setCoverText('')
      setCoverGuess('')
      setCover('nothing')
    }
  }

  const readWithAi = async () => {
    if (!readCoverWithAi || !photo.current) return
    setCover('ai')
    try {
      const result = await readCoverWithAi(jpegBase64(photo.current))
      if (result.found) onCover([result.title, result.author].filter(Boolean).join(' '))
      else setCover('aiNothing')
    } catch (error) {
      // The AI is out for today or unreachable: the device still gets a go at the photo.
      setAiFailed(error instanceof CoverError && error.reason === 'limit' ? 'aiLimit' : 'aiUnavailable')
      await readOnDevice()
    }
  }

  const allowAiAlways = () => {
    try {
      localStorage.setItem(AI_CONSENT_KEY, 'yes')
    } catch {
      // Not stored: the reader is asked again next time.
    }
    setAiAlways(true)
    void readWithAi()
  }

  const stopAi = () => {
    try {
      localStorage.removeItem(AI_CONSENT_KEY)
    } catch {
      // Nothing was stored.
    }
    setAiAlways(false)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <section className="scanner" role="dialog" aria-modal="true" aria-label={t('scanner.title')} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')}>×</button>
        <h2>{t('scanner.title')}</h2>
        <div className="scanner-view">
          <video ref={video} muted playsInline />
          {status === 'scanning' && <div className="scanner-frame" aria-hidden="true"><span /></div>}
          {status !== 'scanning' && <p className="scanner-status">{t(`scanner.${status}`)}</p>}
        </div>
        {status === 'scanning' && <p className="muted">{t('scanner.hint')}</p>}
        <div className="scanner-cover">
          {status === 'scanning' && (
            <button type="button" disabled={cover === 'reading' || cover === 'ai' || cover === 'askAi'} onClick={() => video.current && void capture(async () => frameOf(video.current!))}>
              {t('scanner.readCover')}
            </button>
          )}
          <label className={`button ${cover === 'reading' || cover === 'ai' || cover === 'askAi' ? 'disabled' : ''}`}>
            {t('scanner.coverPhoto')}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={cover === 'reading' || cover === 'ai' || cover === 'askAi'}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void capture(() => imageOf(file))
              }}
            />
          </label>
        </div>
        <p className={cover === 'idle' || cover === 'reading' || cover === 'ai' || cover === 'askAi' ? 'muted' : 'scanner-error'} role="status">
          {t(`scanner.${{ idle: aiAlways && readCoverWithAi ? 'coverHintAi' : 'coverHint', reading: 'coverReading', askAi: 'aiAsk', nothing: 'coverNothing', unsure: 'coverUnsure', ai: 'aiReading', aiNothing: 'aiNothing', aiLimit: 'aiLimit', aiUnavailable: 'aiUnavailable' }[cover]}`)}
        </p>
        {cover === 'askAi' && (
          <div className="scanner-ai">
            <p>{t('scanner.aiConsentAlways')}</p>
            <div className="scanner-cover">
              <button type="button" className="primary" onClick={allowAiAlways}>{t('scanner.aiAllow')}</button>
              <button type="button" onClick={() => void readOnDevice()}>{t('scanner.aiDecline')}</button>
            </div>
          </div>
        )}
        {cover === 'idle' && aiAlways && readCoverWithAi && (
          <button type="button" className="link scanner-read" onClick={stopAi}>{t('scanner.aiStop')}</button>
        )}
        {(cover === 'nothing' || cover === 'unsure') && (
          <>
            <p className="muted scanner-read">{coverText ? t('scanner.coverRead', { text: coverText }) : t('scanner.coverNoText')}</p>
            {cover === 'unsure' && (
              <button type="button" onClick={() => onCover(coverGuess)}>{t('scanner.coverSearchGuess', { query: coverGuess })}</button>
            )}
            {aiFailed ? (
              <p className="muted scanner-read">{t(`scanner.${aiFailed}`)}</p>
            ) : readCoverWithAi ? (
              <div className="scanner-ai">
                <p>{t('scanner.aiConsent')}</p>
                <button type="button" className="primary" onClick={() => void readWithAi()}>{t('scanner.aiRead')}</button>
              </div>
            ) : (
              <p className="muted scanner-read">{t('scanner.aiSignIn')}</p>
            )}
          </>
        )}
      </section>
    </div>
  )
}
