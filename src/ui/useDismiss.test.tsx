// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCloseOnBack } from './useDismiss'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Overlay({ onClose }: { onClose: () => void }) {
  useCloseOnBack(onClose)
  return null
}

let root: Root | null = null
const mount = (onClose: () => void) => {
  root = createRoot(document.createElement('div'))
  act(() => root!.render(<StrictMode><Overlay onClose={onClose} /></StrictMode>))
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 20))

afterEach(() => { act(() => root?.unmount()); root = null })

describe('useCloseOnBack', () => {
  it('adds one history entry, even when strict mode mounts twice', async () => {
    const before = history.length
    mount(() => {})
    await tick()
    expect(history.length).toBe(before + 1)
    expect(history.state).toMatchObject({ lesenestOverlay: 1 })
  })

  it('closes on the back button', async () => {
    const onClose = vi.fn()
    mount(onClose)
    await tick()
    history.back()
    await tick()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes only the topmost of two overlays, by the back button or another way', async () => {
    const [below, above] = [vi.fn(), vi.fn()]
    root = createRoot(document.createElement('div'))
    const show = (second: boolean) => act(() => root!.render(<StrictMode><Overlay onClose={below} />{second && <Overlay onClose={above} />}</StrictMode>))
    show(false)
    show(true)
    await tick()
    expect(history.state).toMatchObject({ lesenestOverlay: 2 })
    history.back()
    await tick()
    expect(above).toHaveBeenCalledTimes(1)
    show(false)
    show(true)
    await tick()
    show(false)
    await tick()
    await tick()
    expect(history.state).toMatchObject({ lesenestOverlay: 1 })
    expect(below).not.toHaveBeenCalled()
  })

  it('takes its entry away when closed another way', async () => {
    mount(() => {})
    await tick()
    act(() => root!.unmount()); root = null
    await tick()
    await tick()
    expect(history.state?.lesenestOverlay).toBeFalsy()
  })
})
