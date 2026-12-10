// Phone location (@capacitor/geolocation: native GPS on iOS/Android, browser geolocation on web)
// plus distance helpers for "shifts near you" and the clock-in site check.
import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'

// Where to turn location back on: the app's own setting, or the browser's for the web app
function deniedMessage() {
  if (Capacitor.isNativePlatform()) return 'Location is turned off for Gilead. Turn it on in your phone Settings → Gilead → Location.'
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
    return 'Location is blocked for Gilead. Turn it on in Settings → Privacy & Security → Location Services → Safari Websites → While Using the App.'
  }
  return "Location is blocked for this site. Allow it from the icon next to the web address, then try again."
}

export type LatLng = { lat: number; lng: number }
export type Fix = LatLng & { accuracy: number }

export class LocationError extends Error {
  constructor(
    public reason: 'denied' | 'unavailable',
    message: string,
  ) {
    super(message)
  }
}

// Asks for permission the first time, then returns the current position.
// `precise` uses GPS (slower, needed for clock-in); otherwise a quick approximate fix is fine.
export async function getCurrentFix({ precise = false } = {}): Promise<Fix> {
  try {
    let perm = await Geolocation.checkPermissions()
    if (perm.location === 'prompt' || perm.location === 'prompt-with-rationale') {
      perm = await Geolocation.requestPermissions({ permissions: ['location'] })
    }
    if (perm.location === 'denied') {
      throw new LocationError(
        'denied',
        deniedMessage(),
      )
    }
  } catch (e) {
    if (e instanceof LocationError) throw e
    // web builds can throw from checkPermissions; fall through and let getCurrentPosition ask
  }

  try {
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: precise,
      timeout: precise ? 15000 : 8000,
      maximumAge: precise ? 0 : 5 * 60 * 1000,
    })
    return { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy ?? 0 }
  } catch (e: any) {
    const denied = /denied|permission/i.test(String(e?.message ?? e))
    throw new LocationError(
      denied ? 'denied' : 'unavailable',
      denied
        ? deniedMessage()
        : "Couldn't get your location. Make sure Location Services are on and try again.",
    )
  }
}

// Postcode / ZIP → coordinates, used when the worker hasn't allowed location (their profile postcode).
// UK postcodes via postcodes.io, US ZIP codes via zippopotam.us (both free, no key).
export async function geocodePostcode(postcode: string): Promise<LatLng | null> {
  const value = postcode.trim()
  try {
    if (/^\d{5}(?:-?\d{4})?$/.test(value)) {
      const res = await fetch(`https://api.zippopotam.us/us/${value.slice(0, 5)}`)
      if (!res.ok) return null
      const p = (await res.json())?.places?.[0]
      return p ? { lat: Number(p.latitude), lng: Number(p.longitude) } : null
    }
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(value.replace(/\s+/g, ''))}`)
    if (!res.ok) return null
    const { result } = await res.json()
    return result?.latitude != null ? { lat: result.latitude, lng: result.longitude } : null
  } catch {
    return null
  }
}

// Great-circle distance in metres.
export function distanceMeters(a: LatLng, b: LatLng) {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// UK-style: "0.3 mi", "12 mi"
export function formatMiles(meters: number) {
  const mi = meters / 1609.344
  return mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`
}
