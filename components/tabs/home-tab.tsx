'use client'

import { Bell, Clock } from 'lucide-react'
import { ShiftCard } from '../shift-card'
import { UserSchema } from '@/lib/schemas/user_schema'
import { ShiftProps } from '@/lib/schemas/shift_schema'
import { byDistance } from '@/lib/sort-shifts'
import { splitMyShifts } from '@/lib/my-shifts'

export function HomeTab({
  onShiftPress,
  bookedIds,
  userData,
  shifts,
  userId,
}: {
  onShiftPress: (s: ShiftProps) => void
  bookedIds: Set<string>
  userData: UserSchema
  shifts: ShiftProps[]
  userId?: string
}) {
  // shifts already worked / missed don't count as upcoming
  const { upcoming } = splitMyShifts(shifts, userId)
  const stats = [
    { label: 'Upcoming', value: String(upcoming.length), sub: 'shifts booked' },
    { label: 'Available', value: String(shifts.filter((s) => s.id && !bookedIds.has(s.id)).length), sub: 'open shifts' },
    { label: 'Reliability', value: '98%', sub: 'to worker' },
  ]

  const nextShift = upcoming[0]?.shift // soonest shift that isn't finished
  // nearest open shifts the worker hasn't booked yet
  const recommended = byDistance(shifts.filter((s) => s.id && !bookedIds.has(s.id))).slice(0, 3)

  return (
    <div className="bg-background">
      <div className="bg-card px-5 pb-5 pt-3">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Welcome back</p>
              <h1 className="font-display text-lg font-bold leading-tight text-foreground">
                {userData.firstName || userData.lastName ? `${userData.firstName ?? ''} ${userData.lastName ?? ''}` : 'there'}
              </h1>
            </div>
          </div>
          <button className="relative flex h-10 w-10 items-center justify-center rounded-full bg-secondary" aria-label="Notifications">
            <Bell size={18} className="text-foreground" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {stats.map(({ label, value, sub }) => (
            <div key={label} className="rounded-2xl bg-secondary p-3 text-center">
              <p className="font-display text-lg font-bold text-foreground">{value}</p>
              <p className="text-[10px] font-semibold text-primary">{label}</p>
              <p className="mt-0.5 text-[9px] text-muted-foreground">{sub}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-5 px-5 py-4">
        {nextShift ? (
          <button onClick={() => onShiftPress(nextShift)} className="w-full rounded-2xl bg-accent p-4 text-left text-accent-foreground">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest opacity-70">Next Shift</span>
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-medium">{nextShift.shiftDate}</span>
            </div>
            <p className="font-display text-lg font-bold">{nextShift.category || 'Shift'}</p>
            <p className="text-sm opacity-80">{nextShift.client} · {nextShift.shiftLocation}</p>
            <div className="mt-3 flex items-center gap-4 text-sm">
              <span className="flex items-center gap-1.5 opacity-90">
                <Clock size={13} />
                {nextShift.clockIn} - {nextShift.clockOut}
              </span>
              <span className="flex items-center gap-1.5 font-bold">£{(nextShift.shiftPay ?? 0).toFixed(2)}</span>
            </div>
          </button>
        ) : (
          <div className="rounded-2xl bg-secondary p-4 text-center">
            <p className="text-sm font-medium text-foreground">No upcoming shifts booked yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Head to Find Shifts to claim your next one.</p>
          </div>
        )}

        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display font-bold text-foreground">Recommended Near You</h2>
          </div>
          {recommended.length === 0 ? (
            <p className="text-sm text-muted-foreground">No shifts available right now — check back soon.</p>
          ) : (
            <div className="space-y-3">
              {recommended.map((shift) => (
                <ShiftCard
                  key={shift.id}
                  shift={shift}
                  onPress={() => onShiftPress(shift)}
                  isBooked={!!shift.id && bookedIds.has(shift.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
