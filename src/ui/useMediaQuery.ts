import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches right now; follows rotation and window resizing. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof matchMedia !== 'function') return () => {}
      const list = matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => typeof matchMedia === 'function' && matchMedia(query).matches,
    () => false,
  )
}

/** Phones and small tablets held either way: touch screens without much room. */
export const SMALL_TOUCH_SCREEN = '(pointer: coarse) and (max-width: 900px), (pointer: coarse) and (max-height: 500px)'
/** Any device whose main pointer is a finger. */
export const TOUCH_SCREEN = '(pointer: coarse)'
/** The system asks for dark colours; index.css switches the page by the same query. */
export const DARK_MODE = '(prefers-color-scheme: dark)'
