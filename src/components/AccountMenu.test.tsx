// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import type { Backend } from '../backend'
import { PENDING_SIGN_IN_KEY } from '../account/pendingSignIn'
import { AccountMenu } from './AccountMenu'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function fakeBackend(verify: () => Promise<void> = async () => {}) {
  return {
    sendSignInLink: vi.fn(async () => {}),
    verifySignInCode: vi.fn(verify),
  } as unknown as Backend & { sendSignInLink: ReturnType<typeof vi.fn>; verifySignInCode: ReturnType<typeof vi.fn> }
}

async function render(backend: Backend) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(
    <AccountMenu backend={backend} account={null} syncStatus="local" onRetry={() => {}} aiSuggestionsOn={false} onAiSuggestionsOn={() => {}} onAiSuggestionsOff={async () => {}} />,
  ))
  await act(async () => host.querySelector<HTMLButtonElement>('.account-button')!.click())
  return { host, unmount: () => act(() => root.unmount()) }
}

async function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function submit(host: HTMLElement) {
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
}

afterEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

describe('AccountMenu sign-in code', () => {
  it('signs in with the code from the email', async () => {
    const backend = fakeBackend()
    const { host } = await render(backend)
    await type(host.querySelector('input[type=email]')!, ' leser@example.ch ')
    await submit(host)
    expect(backend.sendSignInLink).toHaveBeenCalledWith('leser@example.ch', expect.any(String))

    await type(host.querySelector('input.account-code')!, '123 456')
    await submit(host)
    expect(backend.verifySignInCode).toHaveBeenCalledWith('leser@example.ch', '123456')
    expect(localStorage.getItem(PENDING_SIGN_IN_KEY)).toBeNull()
  })

  it('still offers the code field after the app was reloaded', async () => {
    const backend = fakeBackend()
    const first = await render(backend)
    await type(first.host.querySelector('input[type=email]')!, 'leser@example.ch')
    await submit(first.host)
    await first.unmount()

    const { host } = await render(backend)
    expect(host.querySelector('input.account-code')).not.toBeNull()
  })

  it('shows an error for a wrong code and lets the reader start over', async () => {
    const backend = fakeBackend(async () => { throw new Error('Token has expired or is invalid') })
    const { host } = await render(backend)
    await type(host.querySelector('input[type=email]')!, 'leser@example.ch')
    await submit(host)
    await type(host.querySelector('input.account-code')!, '000000')
    await submit(host)
    expect(host.querySelector('[role=alert]')).not.toBeNull()

    await act(async () => host.querySelector<HTMLButtonElement>('.link-button')!.click())
    expect(host.querySelector('input[type=email]')).not.toBeNull()
    expect(localStorage.getItem(PENDING_SIGN_IN_KEY)).toBeNull()
  })
})
