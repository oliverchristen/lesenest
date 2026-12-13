/** The Lesenest mark: an open book in a nest, so the name reads without knowing German. */
export function NestMark() {
  return (
    <svg className="nest-mark" viewBox="0 0 48 40" aria-hidden="true" focusable="false">
      <path d="M24 25 C19 21 12 20 7 21 V7 C12 6 19 7 24 11 Z" fill="var(--paper)" stroke="var(--plum)" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 25 C29 21 36 20 41 21 V7 C36 6 29 7 24 11 Z" fill="var(--mustard)" stroke="var(--plum)" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M11 12 C15 11.5 18 12.3 21 14 M11 16 C15 15.5 18 16.3 21 18" stroke="var(--muted)" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <path d="M3 22 C4 34 13 38 24 38 C35 38 44 34 45 22 C36 25 12 25 3 22 Z" fill="var(--wood)" stroke="var(--plum)" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M8 27 C16 30 30 31 40 27 M12 32.5 C19 34.5 29 34.5 36 32.5" stroke="var(--wood-dark)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M6 24 L11 29 M42 24 L37 29 M17 26 L21 31 M31 26 L27 31" stroke="var(--wood-dark)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
