import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const MARK = 'lesenestOverlay'
let pendingBack: ReturnType<typeof setTimeout> | undefined
/** The open overlays, the topmost last. Each has its own history entry, marked with its place from the bottom. */
const open: object[] = []

/** How many overlays the current history entry stands for. */
function entryDepth(): number {
  return Number((history.state as Record<string, unknown> | null)?.[MARK] ?? 0)
}

/**
 * The browser's back button (and Android's back gesture) closes the overlay instead of leaving the page.
 * Opening adds a history entry; any other way of closing takes that entry away again.
 * Overlays can lie on top of each other: back closes the topmost only. Returns whether this one is the topmost.
 */
export function useCloseOnBack(onClose: () => void): () => boolean {
  const [self] = useState(() => ({}))
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useEffect(() => {
    // Strict mode mounts twice: the first unmount must not step back.
    clearTimeout(pendingBack)
    open.push(self)
    if (entryDepth() < open.length) history.pushState({ ...(history.state as object | null), [MARK]: open.length }, '')
    const onPop = () => { if (entryDepth() <= open.indexOf(self)) close.current() }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      open.splice(open.indexOf(self), 1)
      clearTimeout(pendingBack)
      pendingBack = setTimeout(() => {
        const extra = entryDepth() - open.length
        if (extra > 0) history.go(-extra)
      }, 0)
    }
  }, [self])

  return useCallback(() => open[open.length - 1] === self, [self])
}

/** How far (px) or how fast (px/ms) a downward swipe must go to close. */
const CLOSE_DISTANCE = 110
const CLOSE_SPEED = 0.6
/** Movement before a touch counts as a swipe, so taps and small jitters stay taps. */
const SLOP = 8

/**
 * Swiping the sheet down closes it, as long as its content is scrolled to the top.
 * `scroller` is the element that scrolls inside the sheet; without one the sheet itself scrolls.
 */
export function useSwipeDown(
  sheet: RefObject<HTMLElement | null>,
  scroller: RefObject<HTMLElement | null> | null,
  enabled: boolean,
  onClose: () => void,
) {
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useEffect(() => {
    const el = sheet.current
    if (!enabled || !el) return
    let startY = 0
    let startTime = 0
    let dy = 0
    let tracking = false
    let dragging = false

    const reset = (animate: boolean) => {
      el.style.transition = animate ? 'translate .2s ease-out' : ''
      el.style.translate = ''
    }
    const onStart = (e: TouchEvent) => {
      const scrolled = (scroller?.current ?? el).scrollTop > 0
      tracking = !scrolled && e.touches.length === 1
      dragging = false
      dy = 0
      startY = e.touches[0].clientY
      startTime = e.timeStamp
    }
    const onMove = (e: TouchEvent) => {
      if (!tracking) return
      dy = e.touches[0].clientY - startY
      if (!dragging) {
        // Moving up first means reading on: leave the scrolling to the browser.
        if (dy < -SLOP) { tracking = false; return }
        if (dy < SLOP) return
        dragging = true
        el.style.animation = 'none'
      }
      e.preventDefault()
      el.style.transition = 'none'
      el.style.translate = `0 ${Math.max(0, dy - SLOP)}px`
    }
    const onEnd = (e: TouchEvent) => {
      if (!dragging) { tracking = false; return }
      tracking = dragging = false
      const speed = dy / Math.max(1, e.timeStamp - startTime)
      if (dy > CLOSE_DISTANCE || (dy > 40 && speed > CLOSE_SPEED)) {
        el.style.transition = 'translate .2s ease-in'
        el.style.translate = '0 100vh'
        setTimeout(() => close.current(), 180)
      } else {
        reset(true)
      }
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
      reset(false)
    }
  }, [sheet, scroller, enabled])
}
