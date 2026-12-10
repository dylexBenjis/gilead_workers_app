'use client'

import { Award, ChevronRight, LogOut, Star } from 'lucide-react'
import { UserSchema } from '@/lib/schemas/user_schema'

export function ProfileTab({ userData, onSignOut }: { userData: UserSchema; onSignOut: () => void }) {
  const skills = ['Forklift', 'Food Hygiene L2', 'Manual Handling', 'Customer Service', 'First Aid']

  const achievements = [
    { label: 'Top Rated', color: '#f59e0b', bg: '#fffbeb' },
    { label: '100+ Shifts', color: '#00c896', bg: '#e6faf5' },
    { label: 'Perfect Attendance', color: '#6366f1', bg: '#eef2ff' },
  ]

  const workStats = [
    { label: 'Total Shifts Completed', value: String(userData.pastShifts?.length ?? 0) },
    { label: 'Upcoming Shifts', value: String(userData.nextShifts?.length ?? 0) },
    { label: 'Role', value: userData.role ?? 'Employee' },
  ]

  const settings = ['Notification Preferences', 'Payment Details', 'ID Verification', 'Help & Support']

  const initials =
    ((userData.firstName?.[0] ?? '') + (userData.lastName?.[0] ?? '')).toUpperCase() || 'GH'
  const fullName =
    userData.firstName || userData.lastName ? `${userData.firstName ?? ''} ${userData.lastName ?? ''}`.trim() : 'Your profile'

  return (
    <div className="bg-background">
      <div className="bg-card px-5 pb-6 pt-3">
        <h1 className="mb-4 font-display text-xl font-bold text-foreground">Profile</h1>
        <div className="flex items-center gap-4">
          {userData.photoURL ? (
            <img
              src={userData.photoURL}
              alt={fullName}
              className="h-16 w-16 rounded-2xl object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-xl font-bold text-accent-foreground">
              {initials}
            </div>
          )}
          <div>
            <p className="font-display text-lg font-bold text-foreground">{fullName}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Star size={13} className="fill-amber-400 text-amber-400" />
              <span className="text-sm font-semibold text-foreground">New</span>
              <span className="text-xs text-muted-foreground">(no ratings yet)</span>
            </div>
            {userData.email && <p className="mt-0.5 text-xs text-muted-foreground">{userData.email}</p>}
          </div>
        </div>
      </div>

      <div className="space-y-4 px-5 py-4">
        <div className="rounded-2xl bg-card p-4">
          <h2 className="mb-3 font-display text-sm font-bold text-foreground">Achievements</h2>
          <div className="flex gap-3">
            {achievements.map(({ label, color, bg }) => (
              <div key={label} className="flex-1 rounded-xl p-3 text-center" style={{ background: bg }}>
                <Award size={18} style={{ color }} className="mx-auto mb-1" />
                <p className="text-[10px] font-bold" style={{ color }}>
                  {label}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-foreground">Skills & Certifications</h2>
            <button className="text-xs font-semibold text-primary">Edit</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {skills.map((s) => (
              <span key={s} className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-primary">
                {s}
              </span>
            ))}
            <button className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">+ Add</button>
          </div>
        </div>

        <div className="rounded-2xl bg-card p-4">
          <h2 className="mb-3 font-display text-sm font-bold text-foreground">Work Stats</h2>
          {workStats.map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between border-b border-border py-2.5 last:border-0">
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className="text-sm font-bold text-foreground">{value}</span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-card p-4">
          {settings.map((item) => (
            <div
              key={item}
              className="flex items-center justify-between border-b border-border py-3 last:border-0"
            >
              <span className="text-sm font-medium text-foreground">{item}</span>
              <ChevronRight size={14} className="text-muted-foreground" />
            </div>
          ))}
          <button
            onClick={onSignOut}
            className="flex w-full items-center justify-between py-3 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-red-500">
              <LogOut size={14} /> Sign Out
            </span>
          </button>
        </div>

        <div className="h-4" />
      </div>
    </div>
  )
}
