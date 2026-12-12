/** Simple line icons for the genre tiles. */
const PATHS: Record<string, string> = {
  crime: 'M10 10m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M14.5 14.5 L21 21',
  adventure: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0 -18 M15.5 8.5 L13.5 13.5 L8.5 15.5 L10.5 10.5 Z',
  novel: 'M12 6.5 C9.5 4.5 6 4.5 3 5.5 V19 C6 18 9.5 18 12 20 C14.5 18 18 18 21 19 V5.5 C18 4.5 14.5 4.5 12 6.5 Z M12 6.5 V20',
  comic: 'M4 5 H20 V15 H11 L6 19 V15 H4 Z M8 9 H16 M8 12 H13',
  fantasy: 'M12 3 L14.6 8.6 L20.5 9.3 L16.1 13.3 L17.3 19.2 L12 16.2 L6.7 19.2 L7.9 13.3 L3.5 9.3 L9.4 8.6 Z',
  scienceFiction: 'M12 3 C15 6 16 9 16 13 L18 16 V19 L14.5 17.5 H9.5 L6 19 V16 L8 13 C8 9 9 6 12 3 Z M12 9.5 a1.5 1.5 0 1 0 0 0.1',
  children: 'M7 7 a2.5 2.5 0 1 1 3 -2 M17 7 a2.5 2.5 0 1 0 -3 -2 M12 5 a7 7 0 1 0 0 14 a7 7 0 1 0 0 -14 M9.5 11 h0.1 M14.5 11 h0.1 M10 14.5 q2 1.5 4 0',
  nonfiction: 'M9 18 H15 M10 21 H14 M12 3 a6 6 0 0 0 -3.5 10.9 V16 H15.5 V13.9 A6 6 0 0 0 12 3 Z',
}

export function GenreIcon({ category }: { category: string }) {
  const d = PATHS[category]
  if (!d) return null
  return (
    <svg className="genre-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
