/** Strips spaces and hyphens and upper-cases a trailing x. */
export function cleanIsbn(text: string): string {
  return text.replace(/[\s-]/g, '').toUpperCase()
}

export function isValidIsbn13(isbn: string): boolean {
  if (!/^97[89]\d{10}$/.test(isbn)) return false
  const sum = [...isbn].reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0)
  return sum % 10 === 0
}

export function isValidIsbn10(isbn: string): boolean {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false
  const sum = [...isbn].reduce((acc, d, i) => acc + (d === 'X' ? 10 : Number(d)) * (10 - i), 0)
  return sum % 11 === 0
}

/** Returns the ISBN-13 for a valid ISBN-10 or ISBN-13, or null when the text is no valid ISBN. */
export function toIsbn13(text: string): string | null {
  const isbn = cleanIsbn(text)
  if (isValidIsbn13(isbn)) return isbn
  if (!isValidIsbn10(isbn)) return null
  const body = `978${isbn.slice(0, 9)}`
  const sum = [...body].reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0)
  return `${body}${(10 - (sum % 10)) % 10}`
}
