import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createIsbnDetector } from '../scanner/detector'
import { toIsbn13 } from '../scanner/isbn'
import { frameOf, imageOf, readCover } from '../cover/recognize'

interface Props {
  onFound: (isbn: string) => void
  /** Title and author read from a photo of the front cover. */
  onCover: (query: string) => void
  onClose: () => void
}

type Status = 'starting' | 'scanning' | 'denied' | 'unavailable'

/**
 * Reads the ISBN barcode on the back of a book from the camera, with a field to type it as a fallback.
 * Without a barcode, the front cover can be read instead; that runs on the device.
 */
export function IsbnScanner({ onFound, onCover, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const [cover, setCover] = useState<'idle' | 'reading' | 'nothing'>('idle')
  const [coverText, setCoverText] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<Status>('starting')
  const [typed, setTyped] = useState('')
  const [invalid, setInvalid] = useState(false)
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

  const readFrom = async (image: () => Promise<HTMLCanvasElement>) => {
    setCover('reading')
    try {
      const reading = await readCover(await image(), i18n.language)
      setCoverText(reading.text)
      if (reading.query) onCover(reading.query)
      else setCover('nothing')
    } catch {
      setCoverText('')
      setCover('nothing')
    }
  }

  const submitTyped = () => {
    const isbn = toIsbn13(typed)
    if (isbn) onFound(isbn)
    else setInvalid(true)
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
            <button type="button" disabled={cover === 'reading'} onClick={() => video.current && void readFrom(async () => frameOf(video.current!))}>
              {t('scanner.readCover')}
            </button>
          )}
          <label className={`button ${cover === 'reading' ? 'disabled' : ''}`}>
            {t('scanner.coverPhoto')}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={cover === 'reading'}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void readFrom(() => imageOf(file))
              }}
            />
          </label>
        </div>
        <p className={cover === 'nothing' ? 'scanner-error' : 'muted'} role="status">
          {cover === 'reading' ? t('scanner.coverReading') : cover === 'nothing' ? t('scanner.coverNothing') : t('scanner.coverHint')}
        </p>
        {cover === 'nothing' && (
          <p className="muted scanner-read">{coverText ? t('scanner.coverRead', { text: coverText }) : t('scanner.coverNoText')}</p>
        )}
        <form
          className="scanner-manual"
          onSubmit={(e) => {
            e.preventDefault()
            submitTyped()
          }}
        >
          <label>
            <span>{t('scanner.manual')}</span>
            <input
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              onChange={(e) => { setTyped(e.target.value); setInvalid(false) }}
              placeholder="978-3-…"
              aria-invalid={invalid}
            />
          </label>
          <button type="submit" className="primary">{t('search.button')}</button>
        </form>
        {invalid && <p className="scanner-error" role="alert">{t('scanner.invalid')}</p>}
      </section>
    </div>
  )
}
