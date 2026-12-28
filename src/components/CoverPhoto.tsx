import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { saveOwnCover } from '../cover/ownCovers'
import { coverPhotoUrl } from '../cover/recognize'
import type { Library } from '../library/useLibrary'
import type { LibraryBook } from '../types'
import { Cover } from './Cover'

/** The cover in the details of a library book. Where the catalogues have none, the reader can add a photo of their own. */
export function CoverPhoto({ book, library }: { book: LibraryBook; library: Library }) {
  const { t } = useTranslation()
  const [missing, setMissing] = useState(false)
  const [step, setStep] = useState<'idle' | 'saving' | 'failed'>('idle')

  const choose = async (file: File) => {
    setStep('saving')
    try {
      library.setOwnCover(book.id, await saveOwnCover(await coverPhotoUrl(file)))
      setStep('idle')
    } catch {
      setStep('failed')
    }
  }

  return (
    <div className="cover-photo">
      <Cover book={book} size="L" onMissing={setMissing} />
      {(missing || book.ownCover) && (
        <label className="button cover-photo-choose">
          {t(step === 'saving' ? 'book.photo.saving' : book.ownCover ? 'book.photo.change' : 'book.photo.add')}
          {/* Phones offer the camera and the gallery here. */}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={step === 'saving'}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void choose(file)
            }}
          />
        </label>
      )}
      {book.ownCover && <button type="button" className="link" onClick={() => library.setOwnCover(book.id, null)}>{t('book.photo.remove')}</button>}
      {step === 'failed' && <p className="scanner-error" role="alert">{t('book.photo.failed')}</p>}
    </div>
  )
}
