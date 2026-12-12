import { coverQuery, ocrLanguages, type CoverLine } from './query'

/**
 * Text recognition runs entirely in the browser (Tesseract compiled to WebAssembly). The engine and the
 * language data are served by Lesenest itself under ./ocr/, so the photo never leaves the device.
 */
const OCR_BASE = new URL('ocr/', document.baseURI).href

/** Scales the photo down to a size Tesseract reads quickly, in grey. */
function prepare(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, 1600 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'grayscale(1) contrast(1.2)'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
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

/** Reads the cover and returns a search query from its biggest lines, or '' when nothing was read. */
export async function readCover(image: HTMLCanvasElement, uiLanguage: string): Promise<string> {
  const { createWorker, OEM } = await import('tesseract.js')
  const worker = await createWorker(ocrLanguages(uiLanguage), OEM.LSTM_ONLY, {
    workerPath: `${OCR_BASE}worker.min.js`,
    corePath: `${OCR_BASE}core`,
    langPath: `${OCR_BASE}lang`,
    workerBlobURL: false,
  })
  try {
    const { data } = await worker.recognize(image, {}, { blocks: true, text: false })
    const lines: CoverLine[] = (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        paragraph.lines.map((l) => ({ text: l.text, confidence: l.confidence, top: l.bbox.y0, height: l.bbox.y1 - l.bbox.y0 })),
      ),
    )
    return coverQuery(lines)
  } finally {
    await worker.terminate()
  }
}
