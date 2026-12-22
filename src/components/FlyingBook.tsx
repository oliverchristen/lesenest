import { useEffect, useRef, type CSSProperties } from 'react'
import { spineLook } from '../library/spineLook'
import type { Book } from '../types'
import { Cover } from './Cover'

/** How long the book takes from the shelf to the middle of the screen; matches `book-take` in index.css. */
export const TAKE_MS = 620
/** Width and height of the cover while it flies; matches `.flying-book` in index.css. */
const COVER_W = 168
const COVER_H = 252

interface Props {
  book: Book
  /** Where the spine stood on the shelf when it was tapped. */
  from: DOMRect
  /** The book has arrived in the middle and can open. */
  onArrived: () => void
}

/**
 * The flat shelves' answer to the 3D room: the tapped spine slides out of the shelf, turns its cover
 * towards the reader and flies to the middle, where the open book takes over. Only transforms and opacity
 * are animated, so even old tablets keep up.
 */
export function FlyingBook({ book, from, onArrived }: Props) {
  const done = useRef(onArrived)
  useEffect(() => { done.current = onArrived })
  // In case the animation never ends (tab in the background, animations off), the book still opens.
  useEffect(() => {
    const timer = setTimeout(() => done.current(), TAKE_MS + 150)
    return () => clearTimeout(timer)
  }, [])

  const centerX = innerWidth / 2
  const centerY = innerHeight / 2
  const style = {
    '--cloth': spineLook(book).cloth,
    '--dx': `${from.left + from.width / 2 - centerX}px`,
    '--dy': `${from.top + from.height / 2 - centerY}px`,
    '--sx': from.width / COVER_W,
    '--sy': from.height / COVER_H,
  } as CSSProperties

  return (
    <div className="flying-book-layer" aria-hidden="true">
      <div className="flying-book" style={style} onAnimationEnd={(e) => { if (e.target === e.currentTarget) done.current() }}>
        <Cover book={book} size="L" />
        <span className="flying-book-spine" />
      </div>
    </div>
  )
}
