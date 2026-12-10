// Push notifications via Firebase Cloud Messaging.
// - Native app (Android / iOS): @capacitor-firebase/messaging.
// - Web app (iPhone home-screen app, desktop and Android browsers): firebase/messaging + public/firebase-messaging-sw.js.
// Either way the token goes to the server (/api/register_device), which notifies the worker about their shifts.
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { FirebaseMessaging } from '@capacitor-firebase/messaging'
import { getApp } from 'firebase/app'
import type { User } from 'firebase/auth'
import { API_BASE_URL } from './config'

export type PushData = { type?: string; shiftId?: string }

type Handlers = {
  onReceived: (data: PushData) => void // arrived while the app was open
  onTapped: (data: PushData) => void // worker tapped the notification
}

let listeners: PluginListenerHandle[] = []
let webCleanup: (() => void)[] = []
let currentToken: string | null = null
let current: { user: User; handlers: Handlers } | null = null

// Optional: your own Web Push key from Firebase (Cloud Messaging → Web Push certificates).
// Without it Firebase uses its built-in default key, which works the same.
const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || undefined

async function sendToken(user: User, token: string, method: 'POST' | 'DELETE') {
  const res = await fetch(`${API_BASE_URL}/api/register_device`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify({ token }),
  })
  if (!res.ok) throw new Error(`register_device ${method} failed: ${res.status}`)
}

// ---------------------------------------------------------------- web ----

// What the web app can do about notifications on this device:
//  unsupported    browser can't (or the native app handles it)
//  needs-install  iPhone/iPad in Safari: only works once added to the home screen
//  ios-too-old    home-screen app on iOS older than 16.4, which has no web push
//  default        can ask (needs a tap on a button)
//  granted / denied
export type WebPushStatus = 'unsupported' | 'needs-install' | 'ios-too-old' | 'default' | 'granted' | 'denied'

export function isIos() {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
}

export function webPushStatus(): WebPushStatus {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return 'unsupported'
  if (isIos() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIos() ? 'ios-too-old' : 'unsupported'
  }
  return Notification.permission as WebPushStatus
}

async function webMessaging() {
  const { getMessaging, isSupported } = await import('firebase/messaging')
  if (!(await isSupported())) return null
  return getMessaging(getApp())
}

async function registerWebToken(user: User) {
  const messaging = await webMessaging()
  if (!messaging) return
  const { getToken } = await import('firebase/messaging')
  const config = encodeURIComponent(JSON.stringify(getApp().options))
  const registration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?config=${config}`)
  await navigator.serviceWorker.ready
  const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
  console.log('Web push registered')
  if (!token) return
  currentToken = token
  await sendToken(user, token, 'POST')
}

async function startWebPush(user: User, handlers: Handlers) {
  // opened by tapping a notification while the app was closed: /?shift=<id>
  const params = new URLSearchParams(window.location.search)
  const tappedShift = params.get('shift')
  if (tappedShift) {
    handlers.onTapped({ shiftId: tappedShift })
    params.delete('shift')
    const rest = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''))
  }

  // tapped while the app was already open (sent by the service worker)
  if ('serviceWorker' in navigator) {
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'push-tapped') handlers.onTapped((event.data.data ?? {}) as PushData)
    }
    navigator.serviceWorker.addEventListener('message', onSwMessage)
    webCleanup.push(() => navigator.serviceWorker.removeEventListener('message', onSwMessage))
  }

  if (webPushStatus() !== 'granted') return // waits for the worker to tap "Turn on notifications"

  const messaging = await webMessaging()
  if (!messaging) return
  const { onMessage } = await import('firebase/messaging')
  webCleanup.push(onMessage(messaging, (payload) => handlers.onReceived((payload.data ?? {}) as PushData)))
  await registerWebToken(user)
}

// Call from a button tap: iPhones only show the permission prompt in response to a tap.
// Returns the resulting status so the button can update.
export async function enableWebPush(): Promise<WebPushStatus> {
  if (webPushStatus() !== 'default') return webPushStatus()
  const permission = await Notification.requestPermission() // first thing in the tap, before any other await
  if (permission === 'granted' && current) {
    await stopListening()
    await startWebPush(current.user, current.handlers).catch((e) => console.error('Error turning on notifications:', e))
  }
  return webPushStatus()
}

// ------------------------------------------------------------- shared ----

// Call once after sign-in. Native: asks for permission the first time. Web: registers if already allowed.
export async function startPush(user: User, handlers: Handlers) {
  current = { user, handlers }
  try {
    await stopListening()
    if (!Capacitor.isNativePlatform()) return await startWebPush(user, handlers)

    let perm = await FirebaseMessaging.checkPermissions()
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await FirebaseMessaging.requestPermissions()
    }
    if (perm.receive !== 'granted') return

    listeners.push(
      await FirebaseMessaging.addListener('tokenReceived', ({ token }) => {
        currentToken = token
        sendToken(user, token, 'POST').catch((e) => console.error('Error registering push token:', e))
      }),
      await FirebaseMessaging.addListener('notificationReceived', ({ notification }) => {
        handlers.onReceived((notification.data ?? {}) as PushData)
      }),
      await FirebaseMessaging.addListener('notificationActionPerformed', ({ notification }) => {
        handlers.onTapped((notification.data ?? {}) as PushData)
      }),
    )

    const { token } = await FirebaseMessaging.getToken()
    currentToken = token
    await sendToken(user, token, 'POST')
  } catch (e) {
    // e.g. no APNs key in Firebase yet, the simulator, or a browser without push: notifications just won't arrive
    console.error('Push notifications unavailable:', e)
  }
}

async function stopListening() {
  await Promise.all(listeners.map((l) => l.remove()))
  listeners = []
  webCleanup.forEach((fn) => fn())
  webCleanup = []
}

// Call before signing out, so the next person to use this phone doesn't get this worker's pushes.
export async function stopPush(user: User | null) {
  try {
    await stopListening()
    if (user && currentToken) await sendToken(user, currentToken, 'DELETE')
    if (Capacitor.isNativePlatform()) {
      await FirebaseMessaging.deleteToken()
    } else if (currentToken) {
      const messaging = await webMessaging()
      if (messaging) await (await import('firebase/messaging')).deleteToken(messaging)
    }
  } catch (e) {
    console.error('Error turning off push notifications:', e)
  } finally {
    currentToken = null
    current = null
  }
}
