import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createIsbnDetector } from '../scanner/detector'
import { toIsbn13 } from '../scanner/isbn'
import { CAMERA_TIMEOUT_MS, cameraErrorStatus, canRetry, type CameraStatus } from '../scanner/camera'
import { isAppleMobile } from '../series/push'
import { frameOf, imageOf, jpegBase64, readCover, regionUnder } from '../cover/recognize'
import { SteadyWatcher } from '../cover/steady'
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

type Mode = 'barcode' | 'cover'

/**
 * Finds a book with the camera, in one of two modes: the ISBN barcode on the back, read continuously, or a photo
 * of the front cover, taken with a shutter inside a cover-shaped frame. A cover is read by the AI for signed-in
 * readers who agreed to that, otherwise on the device.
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
  const [status, setStatus] = useState<CameraStatus>('starting')
  /** Bumped by «Try again» to ask for the camera once more. */
  const [attempt, setAttempt] = useState(0)
  /** False when this browser cannot read barcodes; the camera still serves the cover mode. */
  const [barcodes, setBarcodes] = useState(true)
  const [mode, setMode] = useState<Mode>('barcode')
  const modeRef = useRef<Mode>('barcode')
  /** The photo being read, shown in place of the live picture so the reader sees what was sent. */
  const [still, setStill] = useState<string | null>(null)
  const coverFrame = useRef<HTMLDivElement>(null)
  /** Counts photos: a reading that finishes after a newer photo was taken is dropped. */
  const run = useRef(0)
  const found = useRef(onFound)
  useEffect(() => {
    found.current = onFound
  })

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    // Safari can leave the camera request or the first picture pending without an error: say what may be wrong.
    const watchdog = window.setTimeout(() => {
      if (!stopped) setStatus((s) => (s === 'starting' ? 'stuck' : s))
    }, CAMERA_TIMEOUT_MS)
    // The barcode reader loads while the browser asks for the camera, not after.
    const detecting = createIsbnDetector().catch(() => null)
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        clearTimeout(watchdog)
        setStatus('unavailable')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      } catch (err) {
        clearTimeout(watchdog)
        if (!stopped) setStatus(cameraErrorStatus(err))
        return
      }
      // Closed while the browser asked for permission: the cleanup ran before there was a stream to stop.
      const stopStream = () => stream?.getTracks().forEach((track) => track.stop())
      const v = video.current
      if (stopped || !v) {
        stopStream()
        return
      }
      const live = () => {
        if (stopped) return
        clearTimeout(watchdog)
        setStatus('scanning')
      }
      // Safari mutes the camera while another tab or app uses it, and ends it when it takes it away for good.
      const [track] = stream.getVideoTracks()
      track?.addEventListener('mute', () => !stopped && setStatus('busy'))
      track?.addEventListener('unmute', () => v.readyState >= 2 && live())
      track?.addEventListener('ended', () => !stopped && setStatus('busy'))
      v.addEventListener('loadeddata', live, { once: true })
      v.srcObject = stream
      // Not awaited: on iOS the promise can stay pending while the camera is muted.
      void v.play().catch(() => {})
      if (track?.muted) setStatus('busy')
      else if (v.readyState >= 2) live()
      const detector = await detecting
      if (stopped) return
      if (!detector) {
        setBarcodes(false)
        return
      }
      // A single misread passes the checksum only rarely; requiring the same code twice rules it out.
      let last = ''
      const scan = async () => {
        if (stopped || !video.current) return
        if (modeRef.current !== 'barcode' || video.current.readyState < 2) {
          timer = window.setTimeout(scan, 400)
          return
        }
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
      clearTimeout(watchdog)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [attempt])

  /** Asks for the camera once more, after the reader allowed it or closed what held it. */
  const retryCamera = () => {
    setStatus('starting')
    setBarcodes(true)
    setAttempt((a) => a + 1)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  /** Takes the photo, shows it, then reads it with the AI where the reader agreed to that, otherwise on the device. */
  const capture = async (image: () => Promise<HTMLCanvasElement>) => {
    const id = ++run.current
    setCover('reading')
    setAiFailed(null)
    try {
      photo.current = await image()
    } catch {
      if (id !== run.current) return
      setCoverText('')
      setCover('nothing')
      return
    }
    if (id !== run.current) return
    setStill(photo.current.toDataURL('image/jpeg', 0.8))
    if (readCoverWithAi && aiAlways) void readWithAi()
    else if (readCoverWithAi) setCover('askAi')
    else void readOnDevice()
  }

  /** The shutter: the camera picture, cut to the cover frame so that only the cover is read and sent. */
  const shoot = () => {
    const v = video.current
    if (!v) return
    const region = coverFrame.current ? regionUnder(v, coverFrame.current.getBoundingClientRect()) : undefined
    void capture(async () => frameOf(v, region))
  }

  /** Back to the live picture; a reading still under way is dropped. */
  const retake = () => {
    run.current++
    setStill(null)
    setAiFailed(null)
    setCover('idle')
  }

  const switchMode = (next: Mode) => {
    modeRef.current = next
    setMode(next)
    if (next === 'barcode') retake()
  }

  const readOnDevice = async () => {
    if (!photo.current) return
    const id = run.current
    setCover('reading')
    try {
      const reading = await readCover(photo.current, i18n.language)
      if (id !== run.current) return
      setCoverText(reading.text)
      setCoverGuess(reading.query)
      // Only a clearly read title is searched right away: a guess from drawn lettering would search for nonsense.
      // A reading that finds no book at all was misread: offer the AI instead of an empty result list.
      const sure = reading.query && reading.sure && (await (hasResults?.(reading.query) ?? Promise.resolve(true)).catch(() => true))
      if (id !== run.current) return
      if (sure) onCover(reading.query)
      else setCover(reading.query ? 'unsure' : 'nothing')
    } catch {
      if (id !== run.current) return
      setCoverText('')
      setCoverGuess('')
      setCover('nothing')
    }
  }

  const readWithAi = async () => {
    if (!readCoverWithAi || !photo.current) return
    const id = run.current
    setCover('ai')
    try {
      const result = await readCoverWithAi(jpegBase64(photo.current))
      if (id !== run.current) return
      if (result.found) onCover([result.title, result.author].filter(Boolean).join(' '))
      else setCover('aiNothing')
    } catch (error) {
      if (id !== run.current) return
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

  const shootRef = useRef(shoot)
  useEffect(() => {
    shootRef.current = shoot
  })

  // Cover mode takes the photo by itself once a book was held into the frame and is held still.
  const watching = mode === 'cover' && status === 'scanning' && !still && cover === 'idle'
  useEffect(() => {
    if (!watching) return
    const watcher = new SteadyWatcher()
    const sample = document.createElement('canvas')
    sample.width = 24
    sample.height = 36
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    const timer = window.setInterval(() => {
      const v = video.current
      const frame = coverFrame.current
      if (!ctx || !v || !frame || v.readyState < 2) return
      const region = regionUnder(v, frame.getBoundingClientRect(), 0)
      if (!region) return
      ctx.drawImage(v, region.x, region.y, region.width, region.height, 0, 0, sample.width, sample.height)
      const { data } = ctx.getImageData(0, 0, sample.width, sample.height)
      const grey = new Float32Array(data.length / 4)
      for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
      if (watcher.push(grey)) {
        window.clearInterval(timer)
        shootRef.current()
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [watching])

  const busy = cover === 'reading' || cover === 'ai'
  const title = mode === 'barcode' ? t('scanner.title') : t('scanner.coverTitle')

  return (
    <div className="overlay" onClick={onClose}>
      <section className="scanner" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')}>×</button>
        <h2>{title}</h2>
        <div className="scanner-modes" role="group" aria-label={t('scanner.modes')}>
          {(['barcode', 'cover'] as Mode[]).map((m) => (
            <button key={m} type="button" className={`chip ${mode === m ? 'active' : ''}`} aria-pressed={mode === m} onClick={() => switchMode(m)}>
              {t(m === 'barcode' ? 'scanner.modeBarcode' : 'scanner.modeCover')}
            </button>
          ))}
        </div>
        <div className={`scanner-view ${mode === 'cover' ? 'scanner-view-cover' : ''}`}>
          <video ref={video} muted playsInline autoPlay />
          {still && mode === 'cover' && <img className="scanner-still" src={still} alt={t('scanner.stillAlt')} />}
          {status === 'scanning' && mode === 'barcode' && barcodes && <div className="scanner-frame" aria-hidden="true"><span /></div>}
          {status === 'scanning' && mode === 'cover' && !still && <div ref={coverFrame} className="scanner-cover-frame" aria-hidden="true" />}
          {status !== 'scanning' && !still && (
            <div className="scanner-status" role="status">
              <p>{t(`scanner.${status}`)}</p>
              {(status === 'denied' || status === 'stuck') && <p>{t(isAppleMobile() ? 'scanner.allowSafari' : 'scanner.allowBrowser')}</p>}
              {canRetry(status) && <button type="button" onClick={retryCamera}>{t('scanner.retry')}</button>}
            </div>
          )}
          {status === 'scanning' && mode === 'barcode' && !barcodes && <p className="scanner-status">{t('scanner.noBarcodes')}</p>}
          {status === 'scanning' && mode === 'cover' && !still && (
            <button type="button" className="scanner-shutter" onClick={shoot} aria-label={t('scanner.shutter')} title={t('scanner.shutter')} />
          )}
        </div>
        {mode === 'barcode' ? (
          <p className="muted">{t('scanner.hint')}</p>
        ) : (
          <>
            <div className="scanner-cover">
              {still && <button type="button" onClick={retake}>{t('scanner.retake')}</button>}
              <label className="button">
                {t('scanner.coverPhoto')}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void capture(() => imageOf(file))
                  }}
                />
              </label>
            </div>
            <p className={cover === 'idle' || busy || cover === 'askAi' ? 'muted' : 'scanner-error'} role="status">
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
          </>
        )}
      </section>
    </div>
  )
}
