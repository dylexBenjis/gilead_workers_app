'use client'

import { useMemo, useState } from 'react'
import { Calendar, Clock, MapPin } from 'lucide-react'
import { ShiftProps } from '@/lib/schemas/shift_schema'
import { splitMyShifts, type MyShiftState } from '@/lib/my-shifts'

const BADGE: Record<MyShiftState, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'bg-amber-50 text-amber-600' },
  confirmed: { label: 'Confirmed', className: 'bg-secondary text-primary' },
  in_progress: { label: 'In progress', className: 'bg-primary text-primary-foreground' },
  completed: { label: 'Completed', className: 'bg-green-50 text-green-600' },
  missed: { label: 'Incomplete', className: 'bg-amber-500/10 text-amber-700' },
  not_assigned: { label: 'Not assigned', className: 'bg-muted text-muted-foreground' },
  cancelled: { label: 'Cancelled', className: 'bg-destructive/10 text-destructive' },
}

export function BookingsTab({
  shifts,
  userId,
  onShiftPress,
}: {
  shifts: ShiftProps[]
  userId?: string
  onShiftPress: (s: ShiftProps) => void // open the shift (clock in/out, or hours worked once it's done)
}) {
  const [activeSection, setActiveSection] = useState<'upcoming' | 'past'>('upcoming')

  // upcoming: not finished yet; past: worked (clocked out), missed, not picked, or cancelled
  const { upcoming, past } = useMemo(() => splitMyShifts(shifts, userId), [shifts, userId])

  const list = activeSection === 'upcoming' ? upcoming : past

  return (
    <div className="bg-background">
      <div className="bg-card px-5 pb-4 pt-3">
        <h1 className="mb-4 font-display text-xl font-bold text-foreground">My Shifts</h1>
        <div className="flex rounded-xl bg-muted p-1">
          {(['upcoming', 'past'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setActiveSection(s)}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold capitalize transition-all ${
                activeSection === s ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 px-5 py-4">
        {list.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {activeSection === 'upcoming' ? "You haven't booked any upcoming shifts yet." : 'No past shifts yet.'}
          </p>
        )}
        {list.map(({ shift, state }) => {
          const badge = BADGE[state]
          return (
            <button
              key={shift.id}
              type="button"
              onClick={() => onShiftPress(shift)}
              className="w-full rounded-2xl border border-border bg-card p-4 text-left transition-colors active:bg-muted"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-sm font-bold text-primary">
                  {(shift.client || 'GHS').slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{shift.category || 'Shift'}</p>
                      <p className="text-xs text-muted-foreground">{shift.client}</p>
                    </div>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar size={11} /> {shift.shiftDate}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={11} /> {shift.clockIn} - {shift.clockOut}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <MapPin size={11} /> {shift.shiftLocation}
                    </span>
                    <span className="text-sm font-bold text-primary">£{(shift.shiftPay ?? 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
