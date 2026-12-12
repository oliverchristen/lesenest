const COLORS = ['#c8553d', '#f2a541', '#3d7a8c', '#7a9e4f', '#8c5a9e', '#d97a5b']

/** Stable spine colour per book, used where no cover image exists. */
export function colorFor(id: string): string {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}
