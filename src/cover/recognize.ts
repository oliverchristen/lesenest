import { coverQuery, coverScore, ocrLanguages, readText, type CoverLine } from './query'

/**
 * Text recognition runs entirely in the browser (Tesseract compiled to WebAssembly). The engine and the
 * language data are served by Lesenest itself under ./ocr/, so the photo never leaves the device.
 */
const OCR_BASE = new URL('ocr/', document.baseURI).href

/** Brings the photo to a size Tesseract reads well (small type gets too few pixels below that), in grey. */
function prepare(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(2, 2000 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'grayscale(1) contrast(1.4)'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** The same image with light and dark swapped: Tesseract reads dark type on light ground only. */
function inverted(image: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'invert(1)'
  ctx.drawImage(image, 0, 0)
  return canvas
}

export function frameOf(video: HTMLVideoElement): HTMLCanvasElement {
  return prepare(video, video.videoWidth, video.videoHeight)
}

export async function imageOf(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file)
  try {
    return prepare(bitmap, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}

export interface CoverReading {
  /** The search query, or '' when no title could be made out. */
  query: string
  /** All text that was read, to show the user what the camera saw. */
  text: string
}

/** Reads the cover as it is and inverted, and keeps the pass that found more readable text. */
export async function readCover(image: HTMLCanvasElement, uiLanguage: string): Promise<CoverReading> {
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  const worker = await createWorker(ocrLanguages(uiLanguage), OEM.LSTM_ONLY, {
    workerPath: `${OCR_BASE}worker.min.js`,
    corePath: `${OCR_BASE}core`,
    langPath: `${OCR_BASE}lang`,
    workerBlobURL: false,
  })
  try {
    // Covers have scattered text blocks rather than a page of lines.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const read = async (canvas: HTMLCanvasElement): Promise<CoverLine[]> => {
      const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false })
      return (data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) =>
          paragraph.lines.map((l) => ({ text: l.text, confidence: l.confidence, top: l.bbox.y0, height: l.bbox.y1 - l.bbox.y0 })),
        ),
      )
    }
    const passes = [await read(image), await read(inverted(image))]
    const best = coverScore(passes[1]) > coverScore(passes[0]) ? passes[1] : passes[0]
    return { query: coverQuery(best), text: readText(best) }
  } finally {
    await worker.terminate()
  }
}
