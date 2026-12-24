import { describe, expect, it } from 'vitest'
import { cacheVersion, serviceWorkerSource, shouldPrecache } from './serviceWorker'

describe('shouldPrecache', () => {
  it('stores the app but not the large cover recognition files', () => {
    expect(shouldPrecache('assets/index-abc.js')).toBe(true)
    expect(shouldPrecache('icons/chair-192.png')).toBe(true)
    expect(shouldPrecache('ocr/lang/deu.traineddata.gz')).toBe(false)
    expect(shouldPrecache('_headers')).toBe(false)
    expect(shouldPrecache('sw.js')).toBe(false)
    expect(shouldPrecache('version.txt')).toBe(false)
  })
})

describe('cacheVersion', () => {
  it('changes with the files and not with their order', () => {
    expect(cacheVersion(['a.js', 'b.js'])).toBe(cacheVersion(['b.js', 'a.js']))
    expect(cacheVersion(['a.js', 'b.js'])).not.toBe(cacheVersion(['a.js', 'c.js']))
  })
})

describe('serviceWorkerSource', () => {
  it('lists the start page and the app files, and leaves other servers alone', () => {
    const source = serviceWorkerSource(['index.html', 'assets/index-abc.js', 'ocr/worker.min.js'])
    expect(source).toContain('["./","assets/index-abc.js"]')
    expect(source).not.toContain('ocr/worker.min.js')
    expect(source).toContain('if (url.origin !== self.location.origin) return')
  })
})

describe('push messages', () => {
  it('shows them and opens the library when tapped', () => {
    const source = serviceWorkerSource(['index.html'])
    expect(source).toContain("addEventListener('push'")
    expect(source).toContain("addEventListener('notificationclick'")
    // The generated file must be valid JavaScript.
    expect(() => new Function(source)).not.toThrow()
  })
})
