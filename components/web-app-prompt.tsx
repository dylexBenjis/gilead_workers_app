'use client'

// Web app only (not the native Android/iOS app):
//  - iPhone in Safari: how to add Gilead to the home screen, which iOS needs before it allows notifications
//  - otherwise: a button to turn notifications on (iPhones only show the permission prompt after a tap)
import { useEffect, useState } from 'react'
import { Bell, CheckCircle, PlusSquare, Share, X } from 'lucide-react'
import { enableWebPush, webPushStatus, type WebPushStatus } from '@/lib/push'

const DISMISS_KEY = 'gilead-web-prompt-dismissed'

function readDismissed(kind: string) {
  try {
    return localStorage.getItem(DISMISS_KEY) === kind
  } catch {
    return false
  }
}

export function WebAppPrompt() {
  const [status, setStatus] = useState<WebPushStatus>('unsupported')
  const [dismissed, setDismissed] = useState(true)
  const [busy, setBusy] = useState(false)
  const [justEnabled, setJustEnabled] = useState(false)

  useEffect(() => {
    const s = webPushStatus()
    setStatus(s)
    setDismissed(readDismissed(s))
  }, [])

  function dismiss() {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, status)
    } catch {}
  }

  async function turnOn() {
    setBusy(true)
    const s = await enableWebPush()
    setBusy(false)
    setStatus(s)
    if (s === 'granted') {
      setJustEnabled(true)
      setTimeout(() => setJustEnabled(false), 4000)
    }
  }

  if (justEnabled) {
    return (
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
        <CheckCircle size={18} className="shrink-0 text-primary" />
        Notifications are on. We&apos;ll let you know when you&apos;re booked or a shift changes.
      </div>
    )
  }

  if (dismissed) return null

  if (status === 'needs-install') {
    return (
      <div className="relative mx-4 mt-3 rounded-2xl border border-border bg-card p-4">
        <button type="button" onClick={dismiss} aria-label="Hide" className="absolute right-3 top-3 text-muted-foreground">
          <X size={18} />
        </button>
        <p className="pr-6 font-semibold text-foreground">Get shift alerts on your iPhone</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Add Gilead to your home screen to get notifications and open it like an app.
        </p>
        <ol className="mt-3 flex flex-col gap-2 text-sm text-foreground">
          <li className="flex items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold">1</span>
            Tap <Share size={16} className="inline text-primary" aria-label="Share" /> Share at the bottom of Safari
          </li>
          <li className="flex items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold">2</span>
            Choose <PlusSquare size={16} className="inline text-primary" aria-hidden /> Add to Home Screen, then Add
          </li>
          <li className="flex items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold">3</span>
            Open Gilead from your home screen and turn on notifications
          </li>
        </ol>
      </div>
    )
  }

  if (status === 'ios-too-old' || status === 'denied') {
    return (
      <div className="relative mx-4 mt-3 rounded-2xl border border-border bg-card p-4">
        <button type="button" onClick={dismiss} aria-label="Hide" className="absolute right-3 top-3 text-muted-foreground">
          <X size={18} />
        </button>
        <p className="pr-6 font-semibold text-foreground">
          {status === 'denied' ? 'Notifications are turned off' : 'Update your iPhone for notifications'}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {status === 'denied'
            ? 'To hear about your shifts, go to Settings → Notifications → Gilead and turn on Allow Notifications, then reopen Gilead.'
            : 'Notifications need iOS 16.4 or newer. Update in Settings → General → Software Update, then reopen Gilead from your home screen.'}
        </p>
      </div>
    )
  }

  if (status === 'default') {
    return (
      <div className="mx-4 mt-3 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <Bell size={18} />
          </div>
          <div>
            <p className="font-semibold text-foreground">Turn on notifications</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Hear straight away when you&apos;re booked onto a shift, a shift changes, or it&apos;s time to clock in.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={turnOn}
            disabled={busy}
            className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? 'Turning on…' : 'Turn on'}
          </button>
          <button type="button" onClick={dismiss} className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted-foreground">
            Not now
          </button>
        </div>
      </div>
    )
  }

  return null
}
