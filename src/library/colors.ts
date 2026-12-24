const COLORS = ['#2f5d50', '#5f8a76', '#46606b', '#c4694a', '#8a7a4a', '#7d93a0', '#a9705a', '#6d5f7c']

/** Stable spine colour per book, used where no cover image exists. */
export function colorFor(id: string): string {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}
