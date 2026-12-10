import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Inter, Outfit } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' })

export const metadata: Metadata = {
  title: 'Gilead Healthcare Services — Flexible Shift Work',
  description:
    'Find, book and get paid for flexible healthcare and general staffing shifts near you. Flexible staffing. Quality care.',
  generator: 'v0.app',
  // added to the home screen (iPhone): open full screen like an app, named "Gilead"
  appleWebApp: { capable: true, title: 'Gilead', statusBarStyle: 'default' },
  icons: { apple: '/apple-icon.png' },
}

export const viewport: Viewport = {
  themeColor: '#0d1b2a',
  userScalable: false,
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  // draw edge to edge and let env(safe-area-inset-*) report the notch / status bar / home bar
  viewportFit: 'cover',
}

// Chrome on Android fires `beforeinstallprompt` once, often before React has loaded.
// Keep hold of it so the install page's "Install Gilead" button can use it.
const catchInstallPrompt = `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__gileadInstall=e;window.dispatchEvent(new Event('gilead-installable'))});`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${inter.variable} ${outfit.variable} font-sans antialiased`}>
        <script dangerouslySetInnerHTML={{ __html: catchInstallPrompt }} />
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics/>}
      </body>
    </html>
  )
}
