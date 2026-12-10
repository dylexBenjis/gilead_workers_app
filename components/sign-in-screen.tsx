'use client'

import { useState } from 'react'
import type { User } from 'firebase/auth'
import { GileadLogo } from './gilead-logo'
import { checkUserOnBackend, createUser, signInUser } from '@/lib/firebase_client'
import { UserSchema } from '@/lib/schemas/user_schema'
import { type Tab } from '@/lib/job-data'


interface ChildNavProps {
  activeTab: Tab;
  user: User | null; // Add user prop to hold the signed-in user
  // Type setTab as a React Dispatch state updater function
  onTabChange: React.Dispatch<React.SetStateAction<Tab>>; 
  onSignedIn: React.Dispatch<React.SetStateAction<boolean>>;
  setGetProfileData: React.Dispatch<React.SetStateAction<boolean>>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>; // Add setUser prop to update the signed-in user
  setUserData: React.Dispatch<React.SetStateAction<UserSchema>>; // Add setUserData prop to update the user data
  onServerUnreachable: () => void; // signed in, but the profile couldn't be loaded yet (job-app retries)
}
export function SignInScreen({ activeTab, onTabChange, onSignedIn, setGetProfileData, setUser, user, setUserData, onServerUnreachable }: ChildNavProps) {
  const [view, setView] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmedPassword, setConfirmedPassword] = useState('')
  const [name, setName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmedPassword, setShowConfirmedPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; name?: string; confirmedPassword?: string; form?: string }>({})



  function validate() {
    const e: typeof errors = {}
    if (view === 'signup' && !name.trim()) e.name = 'Full name is required'
    if (!email.includes('@')) e.email = 'Enter a valid email address'
    if (password.length < 6) e.password = 'Password must be at least 6 characters'
    if (view === 'signup' && password !== confirmedPassword) e.confirmedPassword = 'Passwords do not match'
    return e
  }

  function handleSubmit() {
    //handle form submission logic here and create new user email and password in firebase auth
    const e = validate()
    if (Object.keys(e).length) {
      setErrors(e)
      return
    }
    setErrors({})
    setLoading(true)
    createUser(email, password)
      .then((userCredential) => {
        // Signed up — this is a brand-new account, so there is no profile
        // document in Firestore yet. Sign them straight in and send them to
        // the profile form instead of leaving them stranded on this screen.
        const user = userCredential.user;
        console.log('User signed up:', user);
        setUser(user);
        setGetProfileData(true);
        onTabChange('home');
        onSignedIn(true);
        setLoading(false);
      })
      .catch((error) => {
        const errorCode = error.code;
        const errorMessage = error.message;
        console.error('Error signing up:', errorCode, errorMessage);
        setErrors({ email: errorMessage });
        setLoading(false);
      }); 
  }

  async function onSignInUsingEmailAndPassword() {
    const e: typeof errors = {}
    if (!email.includes('@')) e.email = 'Enter a valid email address'
    if (!password) e.password = 'Enter your password'
    if (Object.keys(e).length) {
      setErrors(e)
      return
    }
    setErrors({})
    setLoading(true)

    let signedInUser
    try {
      signedInUser = (await signInUser(email, password)).user
    } catch (error: any) {
      console.error('Error signing in:', error?.code, error?.message)
      setErrors({ form: signInErrorMessage(error?.code) })
      setLoading(false)
      return
    }

    // Signed in with Firebase — now ask our server whether this worker has a profile yet.
    // If the server can't be reached the worker still stays signed in (only Log out signs them
    // out); job-app shows a "can't reach the server" banner and loads the profile when it can.
    let checkUserData
    try {
      checkUserData = await checkUserOnBackend()
    } catch (error) {
      console.error('Error reaching the Gilead server:', error)
      setUser(signedInUser)
      setGetProfileData(false)
      onServerUnreachable()
      setLoading(false)
      onTabChange('home')
      onSignedIn(true)
      return
    }

    setUser(signedInUser) // job-app starts presence ("online") for the signed-in worker
    if (checkUserData?.exists) {
      setGetProfileData(false)
      setUserData(checkUserData.user)
    } else {
      // no profile document yet, so collect their details first
      setGetProfileData(true)
    }
    setLoading(false)
    onTabChange('home')
    onSignedIn(true)
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background scrollbar-hide">
      <div
        className="flex shrink-0 flex-col items-center justify-end pb-8 pt-[calc(2.5rem+var(--safe-top))]"
        style={{ background: 'linear-gradient(160deg, #0d2a20 0%, #0d1b2a 100%)', minHeight: 200 }}
      >
        <GileadLogo size={130} light />
        <p className="mt-5 text-xs font-medium uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.35)' }}>
          Flexible staffing. Quality care.
        </p>
      </div>

      <div className="-mt-4 flex flex-1 flex-col rounded-t-[2rem] bg-background px-6 pb-[calc(1.5rem+var(--safe-bottom))] pt-7">
        <div className="mb-6 flex rounded-xl bg-muted p-1">
          {(['signin', 'signup'] as const).map((v) => (
            <button
              key={v}
              onClick={() => {
                setView(v)
                setErrors({})
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${
                view === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              {v === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-4">
          {/* {view === 'signup' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-foreground">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Marcus Bell"
                className={`w-full rounded-xl bg-input-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40 ${
                  errors.name ? 'ring-2 ring-destructive/60' : ''
                }`}
              />
              {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
            </div>
          )} */}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-foreground">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={`w-full rounded-xl bg-input-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40 ${
                errors.email ? 'ring-2 ring-destructive/60' : ''
              }`}
            />
            {errors.email && <p className="mt-1 text-xs text-destructive">{errors.email}</p>}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wide text-foreground">Password</label>
              {view === 'signin' && (
                <button className="text-xs font-semibold text-primary">Forgot password?</button>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={`w-full rounded-xl bg-input-background px-4 py-3 pr-12 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40 ${
                  errors.password ? 'ring-2 ring-destructive/60' : ''
                }`}
              />
              <button
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {showPassword ? (
                    <>
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </>
                  ) : (
                    <>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </>
                  )}
                </svg>
              </button>
            </div>
            {errors.password && <p className="mt-1 text-xs text-destructive">{errors.password}</p>}
          </div>





          {view === 'signup' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wide text-foreground">Confirm Password</label>
            </div>
            <div className="relative">
              <input
                type={showConfirmedPassword ? 'text' : 'password'}
                value={confirmedPassword}
                onChange={(e) => setConfirmedPassword(e.target.value)}
                placeholder="••••••••"
                className={`w-full rounded-xl bg-input-background px-4 py-3 pr-12 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40 ${
                  errors.confirmedPassword ? 'ring-2 ring-destructive/60' : ''
                }`}
              />
              <button
                onClick={() => setShowConfirmedPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
                tabIndex={-1}
                aria-label={showConfirmedPassword ? 'Hide password' : 'Show password'}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {showConfirmedPassword ? (
                    <>
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </>
                  ) : (
                    <>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </>
                  )}
                </svg>
              </button>
            </div>
            {errors.confirmedPassword && <p className="mt-1 text-xs text-destructive">{errors.confirmedPassword}</p>}
          </div>)}











          {view === 'signup' && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              By creating an account you agree to our{' '}
              <button className="font-semibold text-primary">Terms of Service</button> and{' '}
              <button className="font-semibold text-primary">Privacy Policy</button>.
            </p>
          )}

          {errors.form && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-2.5 text-center text-sm font-medium text-destructive">
              {errors.form}
            </p>
          )}

          <button
            onClick={() => {view === 'signup' ? handleSubmit() : onSignInUsingEmailAndPassword()}}
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 font-display text-base font-bold text-primary-foreground transition-all active:scale-[0.98] disabled:opacity-70"
          >
            {loading ? (
              <svg className="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path
                  d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"
                  strokeOpacity="0.4"
                />
                <path d="M12 2v4" />
              </svg>
            ) : null}
            {loading ? 'Please wait…' : view === 'signin' ? 'Sign In' : 'Create Account'}
          </button>

          <div className="my-1 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium text-muted-foreground">or continue with</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => {}}
              className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-3 text-sm font-semibold text-foreground transition-all active:scale-[0.97]"
            >
              <svg width="17" height="17" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              Google
            </button>
            <button
              onClick={onSignInUsingEmailAndPassword}
              className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-3 text-sm font-semibold text-foreground transition-all active:scale-[0.97]"
            >
              <svg width="15" height="17" viewBox="0 0 814 1000" fill="currentColor">
                <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-57.8-155.5-127.4C46 395.7 0 280.3 0 169.6 0 69.7 50.4 15.1 126.2 15.1c75.8 0 126.2 57.4 168.4 57.4 42.2 0 108.4-65.8 185.8-65.8 51.5 0 143.9 21.8 199 131.5zm-234-181.3c-49.3 0-88.3 57.3-88.3 113.2 0 52.7 36.3 113.5 88.3 113.5 47.7 0 88.3-55.6 88.3-113.5 0-53.3-36.3-113.2-88.3-113.2z" />
              </svg>
              Apple
            </button>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          {view === 'signin' ? "Don't have an account? " : 'Already have an account? '}
          <button
            onClick={() => {
              setView(view === 'signin' ? 'signup' : 'signin')
              setErrors({})
            }}
            className="font-semibold text-primary"
          >
            {view === 'signin' ? 'Sign up free' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  )
}

// Turns Firebase Auth error codes into messages a worker can act on.
function signInErrorMessage(code?: string) {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Email or password is incorrect.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes and try again.'
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact Gilead for help.'
    case 'auth/network-request-failed':
      return 'No internet connection. Check your connection and try again.'
    default:
      return 'Could not sign in. Please try again.'
  }
}
