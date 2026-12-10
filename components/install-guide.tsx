'use client'

// The /install page: detects the phone + browser and shows how to add Gilead to the home screen.
import { useEffect, useState, type ReactNode } from 'react'
import { CheckCircle, Copy, Download, EllipsisVertical, Menu, MoreHorizontal, PlusSquare, Share } from 'lucide-react'
import { GileadLogo } from './gilead-logo'
import { Capacitor } from '@capacitor/core'
import { isIos, isStandalone } from '@/lib/push'

// Show the install page instead of the app when it's opened in a browser tab.
// Workers must add Gilead to the home screen; opened from there (or in the native app) it runs as normal.
export function shouldShowInstall() {
  return !Capacitor.isNativePlatform() && !isStandalone()
}

type Device = 'iphone' | 'android'
type Browser = 'safari' | 'ios-other' | 'chrome' | 'samsung' | 'firefox' | 'in-app'

interface Detected {
  device: Device
  browser: Browser
  onPhone: boolean
  installed: boolean
  secure: boolean // phones only install from https:// (or localhost)
}

function detect(): Detected {
  const ua = navigator.userAgent
  const ios = isIos()
  const android = /Android/i.test(ua)
  // Facebook, Instagram, TikTok, Snapchat, LinkedIn… and Android web views can't install apps
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Snapchat|LinkedInApp|Line\/|GSA\/|; wv\)/i.test(ua)
  let browser: Browser = 'chrome'
  if (inApp) browser = 'in-app'
  else if (ios) browser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'ios-other' : 'safari'
  else if (/SamsungBrowser/i.test(ua)) browser = 'samsung'
  else if (/Firefox/i.test(ua)) browser = 'firefox'
  return { device: android ? 'android' : 'iphone', browser, onPhone: ios || android, installed: isStandalone(), secure: window.isSecureContext }
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const pendingPrompt = () => (window as any).__gileadInstall as InstallEvent | undefined

export function InstallGuide() {
  const [found, setFound] = useState<Detected | null>(null)
  const [device, setDevice] = useState<Device>('iphone')
  const [canPrompt, setCanPrompt] = useState(false)
  const [justInstalled, setJustInstalled] = useState(false)
  const [copied, setCopied] = useState(false)
  const [link, setLink] = useState('')

  useEffect(() => {
    const d = detect()
    setFound(d)
    setDevice(d.device)
    setLink(`${location.origin}/install`)
    setCanPrompt(!!pendingPrompt())
    const ready = () => setCanPrompt(true)
    const done = () => {
      setJustInstalled(true)
      setCanPrompt(false)
    }
    window.addEventListener('gilead-installable', ready)
    window.addEventListener('appinstalled', done)
    return () => {
      window.removeEventListener('gilead-installable', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])

  async function install() {
    const e = pendingPrompt()
    if (!e) return
    await e.prompt()
    const { outcome } = await e.userChoice
    ;(window as any).__gileadInstall = undefined
    setCanPrompt(false)
    if (outcome === 'accepted') setJustInstalled(true)
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {}
  }

  // the browser this phone is using; when the worker switches tab, show that phone's usual browser
  const browser: Browser =
    found?.onPhone && device === found.device ? found.browser : device === 'iphone' ? 'safari' : 'chrome'

  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <div
        className="flex flex-col items-center px-6 pb-10 pt-[calc(2.5rem+var(--safe-top))]"
        style={{ background: 'linear-gradient(160deg, #0d2a20 0%, #0d1b2a 100%)' }}
      >
        <GileadLogo size={120} light />
        <h1 className="mt-6 text-center text-2xl font-bold text-white">Get the Gilead app</h1>
        <p className="mt-2 max-w-sm text-center text-sm" style={{ color: 'rgba(255,255,255,0.65)' }}>
          Add Gilead to your home screen to find shifts, clock in and get shift alerts. No app store needed, and it
          takes under a minute.
        </p>
      </div>

      <main className="mx-auto -mt-4 flex max-w-md flex-col gap-4 rounded-t-[2rem] bg-background px-4 pb-[calc(2rem+var(--safe-bottom))] pt-6">
        {!found ? null : found.installed || justInstalled ? (
          <Card>
            <div className="flex items-start gap-3">
              <CheckCircle className="mt-0.5 shrink-0 text-primary" size={22} />
              <div>
                <p className="font-semibold text-foreground">Gilead is on your home screen</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {found.installed
                    ? 'You’re using the app. Tap below to sign in and find shifts.'
                    : 'Open Gilead from your home screen, sign in, then turn on notifications so you hear about your shifts.'}
                </p>
              </div>
            </div>
            {found.installed && (
              <a href="/" className="mt-4 block rounded-xl bg-primary py-3 text-center text-sm font-semibold text-primary-foreground">
                Open Gilead
              </a>
            )}
          </Card>
        ) : (
          <>
            {!found.onPhone && (
              <Card>
                <p className="font-semibold text-foreground">Open this page on your phone</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Gilead is made for your phone. Open this link in your phone’s browser, or send it to yourself:
                </p>
                <LinkRow link={link} copied={copied} onCopy={copyLink} />
              </Card>
            )}

            <div className="flex rounded-xl bg-muted p-1" role="tablist" aria-label="Your phone">
              {(['iphone', 'android'] as const).map((d) => (
                <button
                  key={d}
                  role="tab"
                  aria-selected={device === d}
                  onClick={() => setDevice(d)}
                  className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${
                    device === d ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  {d === 'iphone' ? 'iPhone' : 'Android'}
                </button>
              ))}
            </div>

            {!found.secure ? (
              <Card>
                <p className="font-semibold text-foreground">This link can’t install Gilead</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Phones only install apps from secure links that start with https://. Open the Gilead link you were sent
                  (starting with https://) and follow the steps there.
                </p>
              </Card>
            ) : browser === 'in-app' ? (
              <Card>
                <p className="font-semibold text-foreground">
                  Open this page in {device === 'iphone' ? 'Safari' : 'Chrome'} first
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  You’ve opened the link inside another app, which can’t add Gilead to your home screen. Tap the{' '}
                  {device === 'iphone' ? '⋯ or Share' : '⋮'} menu and choose “Open in{' '}
                  {device === 'iphone' ? 'Safari' : 'Chrome'}” (or “Open in browser”), or copy the link and paste it there.
                </p>
                <LinkRow link={link} copied={copied} onCopy={copyLink} />
              </Card>
            ) : device === 'iphone' ? (
              <Steps
                title={browser === 'safari' ? 'In Safari' : 'In your browser'}
                steps={
                  browser === 'safari'
                    ? [
                        <>
                          Tap <Icon><Share size={16} /></Icon> <b>Share</b> at the bottom of the screen. If you can’t see
                          it, tap <Icon><MoreHorizontal size={16} /></Icon> first.
                        </>,
                        <>
                          Scroll down and tap <Icon><PlusSquare size={16} /></Icon> <b>Add to Home Screen</b>.
                        </>,
                        <>
                          Leave <b>Open as Web App</b> switched on (if you see it), then tap <b>Add</b>.
                        </>,
                        <>Open <b>Gilead</b> from your home screen and sign in.</>,
                      ]
                    : [
                        <>
                          Tap <Icon><Share size={16} /></Icon> <b>Share</b>. In Chrome it’s at the top, next to the web
                          address.
                        </>,
                        <>
                          Tap <Icon><PlusSquare size={16} /></Icon> <b>Add to Home Screen</b>. If it isn’t there, open
                          this page in Safari instead.
                        </>,
                        <>Tap <b>Add</b>.</>,
                        <>Open <b>Gilead</b> from your home screen and sign in.</>,
                      ]
                }
                footnote="Your iPhone keeps the home-screen app separate from Safari, so you’ll sign in once more there. Notifications need iOS 16.4 or newer."
              />
            ) : canPrompt ? (
              <Card>
                <p className="font-semibold text-foreground">Install in one tap</p>
                <p className="mt-1 text-sm text-muted-foreground">Gilead will appear on your home screen like any other app.</p>
                <button
                  type="button"
                  onClick={install}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground"
                >
                  <Download size={18} /> Install Gilead
                </button>
              </Card>
            ) : (
              <Steps
                title={browser === 'samsung' ? 'In Samsung Internet' : browser === 'firefox' ? 'In Firefox' : 'In Chrome'}
                steps={
                  browser === 'samsung'
                    ? [
                        <>
                          Tap <Icon><Menu size={16} /></Icon> <b>Menu</b> at the bottom right.
                        </>,
                        <>Tap <b>Add page to</b>, then <b>Home screen</b>.</>,
                        <>Tap <b>Add</b>, then open <b>Gilead</b> from your home screen.</>,
                      ]
                    : [
                        <>
                          Tap <Icon><EllipsisVertical size={16} /></Icon> <b>menu</b> at the{' '}
                          {browser === 'firefox' ? 'bottom or top right' : 'top right'}.
                        </>,
                        <>
                          Tap <b>Install app</b> or <b>Add to Home screen</b>.
                        </>,
                        <>Tap <b>Install</b>, then open <b>Gilead</b> from your home screen.</>,
                      ]
                }
                footnote="When Gilead opens, sign in and tap “Turn on” so you get shift alerts."
              />
            )}
          </>
        )}

      </main>
    </div>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl border border-border bg-card p-4">{children}</section>
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex translate-y-[3px] items-center text-primary" aria-hidden>
      {children}
    </span>
  )
}

function Steps({ title, steps, footnote }: { title: string; steps: ReactNode[]; footnote?: string }) {
  return (
    <Card>
      <p className="font-semibold text-foreground">{title}</p>
      <ol className="mt-3 flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed text-foreground">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold">
              {i + 1}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {footnote && <p className="mt-4 text-xs text-muted-foreground">{footnote}</p>}
    </Card>
  )
}

function LinkRow({ link, copied, onCopy }: { link: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="mt-3 flex items-center gap-2 rounded-xl bg-muted px-3 py-2">
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">{link}</span>
      <button type="button" onClick={onCopy} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
        <Copy size={14} /> {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}
