import { toIsbn13 } from '../scanner/isbn'

/** How long typing must pause before the search runs by itself. */
export const AUTO_SEARCH_DELAY_MS = 600

/** Fewer letters than this find too much to be useful, so the search waits for more. */
const MIN_LETTERS = 3

/**
 * Whether a pause in typing should start the search for this text.
 * A number that is not yet a whole ISBN waits, so a half-typed ISBN does not search for its digits.
 */
export function shouldAutoSearch(text: string): boolean {
  const trimmed = text.trim()
  if (toIsbn13(trimmed)) return true
  if (/^[\d\s-]*[xX]?$/.test(trimmed)) return false
  return trimmed.length >= MIN_LETTERS
}
