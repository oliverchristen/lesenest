// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { searchLibrary } from '../library/searchLibrary'
import { libraryBook } from '../test/factories'
import { LibrarySearch } from './LibrarySearch'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const books = [
  libraryBook({ id: 'a', title: 'Heidi', authors: ['Johanna Spyri'] }),
  libraryBook({ id: 'b', title: 'Heidi und Peter', authors: ['Johanna Spyri'] }),
]

async function render() {
  const onPick = vi.fn()
  const onCatalogue = vi.fn()
  function Harness() {
    const [query, setQuery] = useState('')
    return <LibrarySearch query={query} onQuery={setQuery} matches={searchLibrary(books, query)} shelfOf={() => 'Krimi'} onPick={onPick} onCatalogue={onCatalogue} />
  }
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<Harness />))
  const input = host.querySelector('input')!
  await act(async () => input.focus())
  const type = (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const press = (key: string) => act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
  return { host, input, type, press, onPick, onCatalogue }
}

afterEach(() => document.body.replaceChildren())

describe('LibrarySearch', () => {
  it('lists matches with their shelf and picks one by click', async () => {
    const view = await render()
    await view.type('spyri')
    const options = view.host.querySelectorAll<HTMLElement>('[role=option]')
    expect(options).toHaveLength(2)
    expect(options[0].textContent).toContain('Krimi')
    await act(async () => options[1].click())
    expect(view.onPick).toHaveBeenCalledWith(books[1])
  })

  it('picks with the arrow keys and Enter, and clears with Escape', async () => {
    const view = await render()
    await view.type('heidi')
    await view.press('ArrowDown')
    await view.press('Enter')
    expect(view.onPick).toHaveBeenCalledWith(books[1])
    await view.press('Escape')
    expect(view.input.value).toBe('')
  })

  it('offers the catalogue when the reader does not own the book', async () => {
    const view = await render()
    await view.type('Momo ')
    await act(async () => view.host.querySelector<HTMLElement>('.library-search-empty button')!.click())
    expect(view.onCatalogue).toHaveBeenCalledWith('Momo')
  })
})
