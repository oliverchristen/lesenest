import type { Backend, PushDevice } from '../backend/types'

// Web push: the browser subscribes at its push service (Google, Apple, Mozilla, Microsoft) with the app's
// public VAPID key; the server stores the subscription and sends encrypted messages to it.

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY

/**
 * Whether this device can get push messages: 'yes'; 'install' on an iPhone or iPad where Lesenest is not on the
 * home screen (Safari offers push only to installed web apps); 'no' otherwise (old browser, build without key).
 */
export type PushSupport = 'yes' | 'install' | 'no'

export function isAppleMobile(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
}

export function pushSupport(): PushSupport {
  if (!publicKey || typeof window === 'undefined') return 'no'
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (isAppleMobile() && !standalone) return 'install'
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'yes' : 'no'
}

/** The VAPID key in the form PushManager.subscribe takes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

export function toDevice(subscription: PushSubscriptionJSON): PushDevice | null {
  const { endpoint, keys } = subscription
  return endpoint && keys?.p256dh && keys.auth ? { endpoint, p256dh: keys.p256dh, auth: keys.auth } : null
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  return 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined
}

/** This device's current subscription, if push is on here. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  return (await registration())?.pushManager.getSubscription() ?? null
}

/** Asks the browser for permission and subscribes; resolves with the device to store on the server. */
export async function subscribe(): Promise<PushDevice> {
  const reg = await registration()
  if (!reg || !publicKey) throw new Error('unsupported')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'denied' : 'dismissed')
  const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
  const device = toDevice(subscription.toJSON())
  if (!device) throw new Error('unsupported')
  return device
}

/** Ends this device's subscription and forgets it on the server (also on sign-out). */
export async function forgetPushDevice(backend: Backend): Promise<void> {
  const subscription = await currentSubscription().catch(() => null)
  if (!subscription) return
  await backend.removePushDevice(subscription.endpoint).catch(() => {})
  await subscription.unsubscribe().catch(() => false)
}
