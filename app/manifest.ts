// Web app manifest: lets workers (mainly on iPhone) add Gilead to their home screen as an app.
// iOS only allows push notifications for a web app opened from its home-screen icon.
import type { MetadataRoute } from 'next'

export const dynamic = 'force-static' // static export

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Gilead Healthcare Services',
    short_name: 'Gilead',
    description: 'Find, book and clock in to Gilead shifts near you.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
