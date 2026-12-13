import { describe, expect, it } from 'vitest'
import type { Book } from '../types'
import { mergeDismissals, toDismissal } from './useDismissals'

const book = (title: string, author: string): Book => ({ id: title, title, authors: [author], subjects: [], languages: [], freeToRead: false })

describe('dismissals', () => {
  it('keys a dismissal by work, so other editions match too', () => {
    const a = toDismissal(book('Matilda', 'Roald Dahl'))
    const b = toDismissal(book('Matilda: Roman', 'Roald Dahl'))
    expect(a.key).toBe(b.key)
    expect(a).toMatchObject({ title: 'Matilda', author: 'Roald Dahl' })
  })

  it('merges two lists, one entry per work, newest wins', () => {
    const old = { key: 'k', title: 'A', author: '', dismissedAt: '2026-12-01T00:00:00Z' }
    const newer = { ...old, title: 'B', dismissedAt: '2026-12-13T00:00:00Z' }
    const other = { key: 'x', title: 'X', author: '', dismissedAt: '2026-12-05T00:00:00Z' }
    expect(mergeDismissals([old, other], [newer])).toEqual([other, newer])
  })
})
