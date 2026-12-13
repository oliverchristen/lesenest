import { coverQuery, coverQueryIsSure, coverScore, ocrLanguages, readText, type CoverLine } from './query'

/**
 * Text recognition runs entirely in the browser (Tesseract compiled to WebAssembly). The engine and the
 * language data are served by Lesenest itself under ./ocr/, so the photo never leaves the device.
 */
const OCR_BASE = new URL('ocr/', document.baseURI).href

/** Draws a picture onto a new canvas of the given size, through a CSS filter. */
function draw(source: CanvasImageSource, width: number, height: number, filter = 'none'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const ctx = canvas.getContext('2d')!
  ctx.filter = filter
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** The photo in colour, at a size Tesseract reads well (small type gets too few pixels below that). */
function prepare(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(2, 2000 / Math.max(width, height))
  return draw(source, width * scale, height * scale)
}

/**
 * The photo as a base64 JPEG of at most 1024 px, for the AI fallback: enough to read a cover,
 * small enough to upload quickly.
 */
export function jpegBase64(photo: HTMLCanvasElement): string {
  const scale = Math.min(1, 1024 / Math.max(photo.width, photo.height))
  return draw(photo, photo.width * scale, photo.height * scale).toDataURL('image/jpeg', 0.85).split(',')[1] ?? ''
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
  /** True when the query was read clearly enough to search for it without asking. */
  sure: boolean
}

/** A slow phone needs several seconds per pass; past this, something is stuck and the user should not wait. */
const TIMEOUT_MS = 45_000

/** Reads the cover as it is and inverted, and keeps the pass that found more readable text. */
export async function readCover(image: HTMLCanvasElement, uiLanguage: string): Promise<CoverReading> {
  let timer = 0
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  })
  try {
    return await Promise.race([recognize(image, uiLanguage), timeout])
  } finally {
    clearTimeout(timer)
  }
}

async function recognize(image: HTMLCanvasElement, uiLanguage: string): Promise<CoverReading> {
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
    // Grey with more contrast, then the same with light and dark swapped: Tesseract reads dark type on light ground only.
    const grey = draw(image, image.width, image.height, 'grayscale(1) contrast(1.4)')
    const passes = [await read(grey), await read(draw(grey, grey.width, grey.height, 'invert(1)'))]
    const best = coverScore(passes[1]) > coverScore(passes[0]) ? passes[1] : passes[0]
    return { query: coverQuery(best), text: readText(best), sure: coverQueryIsSure(best) }
  } finally {
    await worker.terminate()
  }
}
