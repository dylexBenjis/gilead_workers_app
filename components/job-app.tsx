'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Briefcase, CheckCircle, DollarSign, Home, Search, User } from 'lucide-react'
import { SplashScreen } from './splash-screen'
import { SignInScreen } from './sign-in-screen'
import { ShiftDetail } from './shift-detail'
import { HomeTab } from './tabs/home-tab'
import { ShiftsTab } from './tabs/shifts-tab'
import { BookingsTab } from './tabs/bookings-tab'
import { EarningsTab } from './tabs/earnings-tab'
import { ProfileTab } from './tabs/profile-tab'
import { type Tab } from '@/lib/job-data'
import { GileadLogo_horizontal } from './gilead-logo'
import { UserForm } from './collect-user-info'
import { User as User_firebase_type } from 'firebase/auth'
import { UserSchema } from '@/lib/schemas/user_schema'
import {
  applyToShift,
  withdrawFromShift,
  checkUserOnBackend,
  onAuthChange,
  pausePresence,
  resumePresence,
  signOutUser,
  startPresence,
  stopPresence,
} from './../lib/firebase_client'
import { ShiftProps } from '@/lib/schemas/shift_schema'
import { API_BASE_URL } from '@/lib/config'
import { distanceMeters, geocodePostcode, getCurrentFix, type LatLng } from '@/lib/location'
import { startPush, stopPush } from '@/lib/push'
import { WebAppPrompt } from '@/components/web-app-prompt'
import { InstallGuide, shouldShowInstall } from '@/components/install-guide'

const navItems = [
  { id: 'home', icon: Home, label: 'Home' },
  { id: 'shifts', icon: Search, label: 'Find Shifts' },
  { id: 'bookings', icon: Briefcase, label: 'My Shifts' },
  { id: 'earnings', icon: DollarSign, label: 'Earnings' },
  { id: 'profile', icon: User, label: 'Profile' },
] as { id: Tab; icon: typeof Home; label: string }[]

// Marks the signed-in worker online in the Realtime Database (admin portal "Online now" /
// "Last seen"), and offline while the app is in the background.
function usePresence(user: User_firebase_type | null) {
  useEffect(() => {
    if (!user?.uid) return
    startPresence(user.uid)
    const handle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) resumePresence()
      else pausePresence()
    })
    return () => {
      handle.then((h) => h.remove())
    }
  }, [user?.uid])
}

export function JobApp() {
  // in a browser tab only the install page shows; the home-screen app goes straight to the splash
  const [installGate, setInstallGate] = useState<'checking' | 'show' | 'pass'>('checking')
  useEffect(() => setInstallGate(shouldShowInstall() ? 'show' : 'pass'), [])
  const [splashDone, setSplashDone] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [tab, setTab] = useState<Tab>('home')
  const [selectedShift, setSelectedShift] = useState<ShiftProps | null>(null)
  const [bookedIds, setBookedIds] = useState<Set<string>>(new Set())
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [showBookingSuccess, setShowBookingSuccess] = useState(false)
  const [getProfileData, setGetProfileData] = useState(false)
  const [user, setUser] = useState<User_firebase_type | null>(null)
  const [userData, setUserData] = useState<UserSchema>({} as UserSchema)
  const [authChecked, setAuthChecked] = useState(false) // saved sign-in has been read back
  const [profileLoaded, setProfileLoaded] = useState(true) // false: couldn't reach server for the profile yet

  usePresence(user)

  // Load the worker's profile for a restored session. If the server can't be reached the worker
  // stays signed in (only Log out signs them out); this is retried when the app comes back.
  const loadProfile = useCallback(async () => {
    try {
      const data = await checkUserOnBackend()
      if (data?.exists) {
        setUserData(data.user)
        setGetProfileData(false)
      } else if (data) {
        setGetProfileData(true) // signed in but never filled in their details
      }
      setProfileLoaded(true)
    } catch (error) {
      console.error('Error loading profile:', error)
      setProfileLoaded(false)
    }
  }, [])

  function resetSignedOut() {
    setUser(null)
    setUserData({} as UserSchema)
    setBookedIds(new Set())
    setSignedIn(false)
    setGetProfileData(false)
    setProfileLoaded(true)
    setTab('home')
    setMyLocation(null)
    setSelectedShift(null)
  }

  // Stay signed in across app restarts: Firebase keeps the session on the phone, and the first
  // auth callback hands it back. Fresh sign-ins are handled by SignInScreen itself.
  useEffect(() => {
    let first = true
    return onAuthChange(async (restored) => {
      if (first) {
        first = false
        if (restored) {
          setUser(restored)
          setSignedIn(true)
          await loadProfile()
        }
        setAuthChecked(true)
        return
      }
      // session ended outside Log out (e.g. account disabled or deleted)
      if (!restored) resetSignedOut()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleBook(shift: ShiftProps) {
    if (!shift.id) return
    setBookingError(null)
    try {
      const result = await applyToShift(shift.id)
      console.log('Shift application result:', result)
      setBookedIds((prev) => new Set(prev).add(shift.id!))
      setSelectedShift(null)
      setShowBookingSuccess(true)
      setTimeout(() => setShowBookingSuccess(false), 2500)
    } catch (err: any) {
      console.error('Error booking shift:', err)
      setBookingError(err?.message ?? 'Could not book this shift. Please try again.')
    }
  }

  async function handleWithdraw(shift: ShiftProps) {
    if (!shift.id) return
    setBookingError(null)
    try {
      await withdrawFromShift(shift.id)
      setBookedIds((prev) => {
        const next = new Set(prev)
        next.delete(shift.id!)
        return next
      })
      setSelectedShift(null)
      fetchShifts()
      loadProfile() // upcoming count
    } catch (err: any) {
      setBookingError(err?.message ?? 'Could not withdraw from this shift.')
    }
  }

  // The only way a worker is signed out of the app
  async function handleSignOut() {
    await stopPush(user) // stop this phone getting the worker's notifications
    await stopPresence() // mark offline while still allowed to write
    await signOutUser().catch((e) => console.error('Error signing out:', e))
    resetSignedOut()
  }

  // Fetching shifts from the admin-portal backend (MongoDB)
  const [shifts, setShifts] = useState<ShiftProps[]>([])
  const [shiftsLoading, setShiftsLoading] = useState(false)

  const fetchShifts = useCallback(async () => {
    if (!user) return
    setShiftsLoading(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/get_shift`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Failed to load shifts')
      setShifts(data.shifts ?? [])
    } catch (error) {
      console.error('Error fetching shifts:', error)
    } finally {
      setShiftsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user?.uid) {
      fetchShifts()
    }
  }, [user?.uid, fetchShifts])

  // Keep pointers to the latest values for listeners registered once (push, app resume)
  const fetchShiftsRef = useRef(fetchShifts)
  const profileLoadedRef = useRef(profileLoaded)
  useEffect(() => {
    fetchShiftsRef.current = fetchShifts
    profileLoadedRef.current = profileLoaded
  }, [fetchShifts, profileLoaded])

  // Reload whenever the app comes back to the foreground, so approvals show up without a restart
  useEffect(() => {
    if (!user?.uid) return
    const handle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return
      fetchShiftsRef.current()
      if (!profileLoadedRef.current) loadProfile()
    })
    return () => {
      handle.then((h) => h.remove())
    }
  }, [user?.uid])

  // ---- Push notifications (approved / removed from a shift) ----
  const [openShiftId, setOpenShiftId] = useState<string | null>(null) // set when a notification is tapped
  useEffect(() => {
    if (!user) return
    startPush(user, {
      onReceived: () => fetchShiftsRef.current(),
      onTapped: (data) => {
        if (data.shiftId) setOpenShiftId(data.shiftId)
        fetchShiftsRef.current()
      },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid])

  // Open the shift from a tapped notification once it's in the list
  useEffect(() => {
    if (!openShiftId) return
    const shift = shiftsWithDistance.find((s) => s.id === openShiftId)
    if (shift) {
      setSelectedShift(shift)
      setOpenShiftId(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openShiftId, shifts])

  // ---- Location: distance to each shift ----
  // Phone location if allowed, otherwise the postcode on the worker's profile.
  const [myLocation, setMyLocation] = useState<LatLng | null>(null)
  useEffect(() => {
    if (!user?.uid || myLocation) return
    let cancelled = false
    getCurrentFix()
      .then((fix) => !cancelled && setMyLocation(fix))
      .catch(async () => {
        const fromPostcode = userData.postCode ? await geocodePostcode(userData.postCode) : null
        if (!cancelled && fromPostcode) setMyLocation(fromPostcode)
      })
    return () => {
      cancelled = true
    }
  }, [user?.uid, userData.postCode, myLocation])

  const shiftsWithDistance = useMemo(
    () =>
      shifts.map((s) =>
        myLocation && s.shiftLat != null && s.shiftLng != null
          ? { ...s, distanceM: distanceMeters(myLocation, { lat: s.shiftLat, lng: s.shiftLng }) }
          : s,
      ),
    [shifts, myLocation],
  )

  // The open shift is a copy taken when it was tapped, so swap in the fresh version after a
  // reload (e.g. after clocking in) or reopening it would show stale clock in/out times.
  useEffect(() => {
    setSelectedShift((prev) => (prev ? shiftsWithDistance.find((s) => s.id === prev.id) ?? prev : prev))
  }, [shiftsWithDistance])

  // Keep the "already applied" set in sync with the fetched shift data, in
  // case the user applied from another device/session.
  useEffect(() => {
    if (!user?.uid) return
    // the server's list is the truth (they may have withdrawn, or applied elsewhere)
    setBookedIds(new Set(shifts.filter((s) => s.appliedEmployee?.includes(user.uid)).map((s) => s.id!)))
  }, [shifts, user?.uid])

  if (installGate === 'checking') return <div className="h-dvh bg-background" />
  if (installGate === 'show') return <InstallGuide />

  return (
    <div className="flex h-100vh items-center justify-center bg-background font-sans">
      <div className="relative flex w-full max-w-[window.innerWidth] flex-col overflow-hidden  ">

        {!splashDone && <SplashScreen onDone={() => setSplashDone(true)} />}

        {/* splash finished but the saved sign-in / profile is still loading */}
        {splashDone && !authChecked && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-background">
            <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        )}

        {(splashDone && authChecked && !signedIn) && (
          <div className="fixed inset-0 z-40 bg-background">
            <SignInScreen
              activeTab={tab}
              onTabChange={setTab}
              setUserData={setUserData}
              setUser={setUser}
              user={user}
              onSignedIn={setSignedIn}
              setGetProfileData={setGetProfileData}
              onServerUnreachable={() => setProfileLoaded(false)}
            />
          </div>
        )}

        {getProfileData && (
          <div className="flex flex-col overflow-hidden fixed inset-0 z-40 bg-background">
            <div className="flex-1 overflow-y-auto">
              <UserForm
                user={user}
                onSaved={() => {
                  setGetProfileData(false)
                  setUserData((prev) => ({ ...prev, uid: user?.uid, email: user?.email ?? prev.email }))
                }}
              />
            </div>
          </div>
        )}

        {splashDone && authChecked && signedIn && (
          <>
            {/* top nav */}
            {tab !== 'shifts' && (
              <div className="z-50 shrink-0 fixed top-0 left-0 right-0 border-b border-border bg-card px-2 pb-4 pt-[calc(0.5rem+var(--safe-top))]">
                <div className="flex justify-around">
                  <div className="flex flex-col items-center gap-1 rounded-xl px-3 py-1.5">
                    <GileadLogo_horizontal size={40} />
                  </div>
                </div>
              </div>
            )}
            {/*Main content*/}
            <div
              className={`flex-1 pb-[calc(5rem+var(--safe-bottom))] ${
                tab !== 'shifts'
                  ? 'pt-[calc(3.75rem+var(--safe-top))]' // below the logo bar
                  : selectedShift
                    ? 'pt-[var(--safe-top)]' // shift opened from Find Shifts: no logo bar, clear the status bar
                    : '' // Find Shifts list: its sticky header pads itself
              }`}
            >
              {selectedShift ? (
                <ShiftDetail
                  shift={selectedShift}
                  user={user}
                  onClockChange={() => {
                    fetchShifts()
                    loadProfile() // clock-out moves the shift to past shifts: refresh the counts
                  }}
                  onBack={() => {
                    setSelectedShift(null)
                    setBookingError(null)
                  }}
                  onBook={handleBook}
                  onWithdraw={handleWithdraw}
                  isBooked={!!selectedShift.id && bookedIds.has(selectedShift.id)}
                  bookingError={bookingError}
                  isConfirmed={!!selectedShift.id && selectedShift.approvedEmployee?.some((e) => e.id === user?.uid)}
                />
              ) : tab === 'home' ? (
                <>
                  {/* web app only: add-to-home-screen guide (iPhone) / turn on notifications */}
                  <WebAppPrompt />
                  <HomeTab
                    onShiftPress={setSelectedShift}
                    bookedIds={bookedIds}
                    userData={userData}
                    shifts={shiftsWithDistance}
                    userId={user?.uid}
                  />
                </>
              ) : tab === 'shifts' ? (
                <ShiftsTab shifts={shiftsWithDistance} loading={shiftsLoading} onShiftPress={setSelectedShift} bookedIds={bookedIds} />
              ) : tab === 'bookings' ? (
                <BookingsTab shifts={shiftsWithDistance} userId={user?.uid} onShiftPress={setSelectedShift} />
              ) : tab === 'earnings' ? (
                <EarningsTab shifts={shiftsWithDistance} userId={user?.uid} onShiftPress={setSelectedShift} />
              ) : (
                <ProfileTab userData={userData} onSignOut={handleSignOut} />
              )}
            </div>

            {/* Signed in, but the Gilead server couldn't be reached (no signal / server down) */}
            {!profileLoaded && !selectedShift && (
              <div className="fixed bottom-[calc(5.25rem+var(--safe-bottom))] left-4 right-4 z-50 flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-lg">
                <span className="flex-1 text-sm">Can&apos;t reach the Gilead server. Your shifts will load when you&apos;re back online.</span>
                <button
                  type="button"
                  onClick={async () => {
                    await loadProfile()
                    fetchShifts()
                  }}
                  className="shrink-0 rounded-lg bg-background/15 px-3 py-1.5 text-xs font-semibold"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Success toast */}
            {showBookingSuccess && (
              <div
                className="fixed left-4 right-4 top-[calc(4.5rem+var(--safe-top))] z-50 flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-primary-foreground shadow-lg"
                style={{ animation: 'slideDown 0.3s ease' }}
              >
                <CheckCircle size={18} />
                <span className="text-sm font-semibold">Shift booked! We&apos;ll confirm shortly.</span>
              </div>
            )}

            {/* Bottom nav */}
            {!selectedShift && (
              <div className="shrink-0 fixed bottom-0 left-0 right-0 border-t border-border bg-card px-2 pb-[calc(1rem+var(--safe-bottom))] pt-2">
                <div className="flex justify-around">
                  {navItems.map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      onClick={() => setTab(id)}
                      className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 transition-all ${
                        tab === id ? 'text-primary' : 'text-muted-foreground'
                      }`}
                    >
                      <div className={`relative rounded-xl p-1.5 transition-all ${tab === id ? 'bg-secondary' : ''}`}>
                        <Icon size={20} strokeWidth={tab === id ? 2.5 : 1.8} />
                      </div>
                      <span className={`text-[10px] font-medium ${tab === id ? 'text-primary' : 'text-muted-foreground'}`}>
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
