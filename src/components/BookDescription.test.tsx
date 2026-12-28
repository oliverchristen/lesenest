// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { libraryBook } from '../test/factories'
import { BookDescription } from './BookDescription'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const LINK = 'https://services.dnb.de/plus/idn/7/blurb/'
const { findGermanBlurb } = vi.hoisted(() => ({ findGermanBlurb: vi.fn() }))
vi.mock('../api/blurb', () => ({ findGermanBlurb }))
const { loadBookText } = vi.hoisted(() => ({ loadBookText: vi.fn() }))
vi.mock('../api/bookText', () => ({ loadBookText, knownBookText: () => undefined }))

const ENGLISH = 'A leading sociologist examines the relationship between the bankers and the war.'
const book = libraryBook({ title: 'Die Schweiz, das Gold und die Toten', authors: ['Jean Ziegler'], language: 'ger' })

async function render(text: string | null, aiText: string | null = null) {
  loadBookText.mockReset().mockResolvedValue(aiText)
  findGermanBlurb.mockReset().mockResolvedValue(LINK)
  const host = document.createElement('div')
  document.body.append(host)
  await act(async () => createRoot(host).render(<BookDescription book={book} description={text === null ? null : { text, fromWork: true, foreign: text === ENGLISH }} fold />))
  return host
}

afterEach(() => vi.unstubAllGlobals())

describe('BookDescription', () => {
  it('shows an English text about a German book only in translation', async () => {
    vi.stubGlobal('Translator', {
      availability: async () => 'downloadable',
      create: async () => ({ translate: async (text: string) => `[de] ${text}`, destroy: () => {} }),
    })
    const host = await render(ENGLISH)
    const button = () => host.querySelector<HTMLButtonElement>('.description-links button')!
    expect(button().textContent).toBe('Auf Deutsch übersetzen')
    expect(host.textContent).not.toContain(ENGLISH)
    expect(host.textContent).toContain('Keine Beschreibung in der Sprache des Buchs')
    await act(async () => button().click())
    expect(host.textContent).toContain(`[de] ${ENGLISH}`)
    expect(host.textContent).toContain('Automatisch übersetzt')
    expect(button()).toBeNull()
  })

  it('shows the English text of an English book', async () => {
    const host = document.createElement('div')
    const english = libraryBook({ title: 'Mort', language: 'eng' })
    await act(async () => createRoot(host).render(<BookDescription book={english} description={{ text: ENGLISH, fromWork: false }} fold />))
    expect(host.textContent).toContain(ENGLISH)
  })

  it('links the German text, also without a translator or a description', async () => {
    for (const text of [ENGLISH, null]) {
      const host = await render(text)
      expect(host.querySelector('.description-links button')).toBeNull()
      expect(host.querySelector('.description-links a')?.getAttribute('href')).toBe(LINK)
    }
  })

  it('shows a text by an AI, marked as such, where there is none in the language of the book', async () => {
    for (const text of [ENGLISH, null]) {
      const host = await render(text, 'Ziegler beschreibt den Goldhandel der Schweizer Banken.')
      expect(host.textContent).toContain('Ziegler beschreibt den Goldhandel')
      expect(host.textContent).toContain('von einer KI')
      expect(host.textContent).not.toContain('Keine Beschreibung')
      expect(host.querySelector('.description-links a')?.getAttribute('href')).toBe(LINK)
    }
  })

  it('says so when the AI has no text either', async () => {
    const host = await render(null)
    expect(host.textContent).toContain('Keine Beschreibung vorhanden')
    expect(host.textContent).not.toContain('von einer KI')
  })

  it('adds nothing to a German text', async () => {
    const host = await render('Der Autor zeigt mit seinem Bericht, wie die Banken in der Schweiz sich für das Gold interessierten.')
    expect(findGermanBlurb).not.toHaveBeenCalled()
    expect(loadBookText).not.toHaveBeenCalled()
    expect(host.querySelector('.description-links')).toBeNull()
    expect(host.textContent).not.toContain('Originalausgabe')
  })
})
