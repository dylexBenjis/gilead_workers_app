// This app is built with `output: 'export'` (see next.config.ts) so it can be
// shipped inside the Capacitor mobile shell — that means it can never have
// its own API routes. All shift/user data instead comes from the separate
// gilead-admin-portal backend. Point this at wherever that backend is
// running: a local dev server while developing, and your deployed backend
// URL in production/mobile builds.
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:3000'
