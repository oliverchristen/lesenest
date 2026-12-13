/** How long typing must pause before the search runs by itself. */
export const AUTO_SEARCH_DELAY_MS = 600

/** Fewer letters than this find too much to be useful, so the search waits for more. */
const MIN_LETTERS = 3

/** Whether a pause in typing should start the search for this text. */
export function shouldAutoSearch(text: string): boolean {
  return text.trim().length >= MIN_LETTERS
}
