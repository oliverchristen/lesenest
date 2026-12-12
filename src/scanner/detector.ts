/** The subset of the Barcode Detection API the scanner uses. */
export interface IsbnDetector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>
}

interface NativeDetectorClass {
  new (options: { formats: string[] }): IsbnDetector
  getSupportedFormats(): Promise<string[]>
}

/**
 * Uses the browser's own barcode detector where it reads EAN-13 (Chrome on Android, macOS),
 * otherwise a WebAssembly build of ZXing that is loaded only when needed.
 */
export async function createIsbnDetector(): Promise<IsbnDetector> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector
  if (Native) {
    try {
      if ((await Native.getSupportedFormats()).includes('ean_13')) return new Native({ formats: ['ean_13'] })
    } catch {
      // Fall through to the WebAssembly detector.
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  // Ship the WebAssembly file with the app instead of fetching it from a CDN, so scanning works offline.
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
  })
  return new BarcodeDetector({ formats: ['ean_13'] })
}
