'use client'

import { useState } from 'react'
import { ArrowLeft, Calendar, Check, CheckCircle, Clock, MapPin, Users, X } from 'lucide-react'
import type { ShiftProps } from '@/lib/schemas/shift_schema'
import ClockIn from './clock_in'
import { User } from 'firebase/auth'

// 450 → "7h 30m", 480 → "8h"
function formatHours(minutes: number) {
  const m = Math.max(0, Math.round(minutes))
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`
}

export function ShiftDetail({
  shift,
  onBack,
  onBook,
  onWithdraw,
  isBooked,
  bookingError,
  isConfirmed,
  user,
  onClockChange,
}: {
  shift: ShiftProps
  onBack: () => void
  onBook: (s: ShiftProps) => void | Promise<void>
  onWithdraw: (s: ShiftProps) => void | Promise<void>
  isBooked: boolean
  bookingError?: string | null
  isConfirmed: boolean
  user: User | null// Replace 'any' with the actual type for the user object
  onClockChange?: () => void // called after a successful clock in/out so the shift can be reloaded
}) {
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  // can they still pull out in the app? applications: until it starts; assigned: until 24h before
  const startsAt = new Date(`${shift.shiftDate}T${shift.clockIn}`).getTime()
  const clockedIn = !!shift.approvedEmployee?.find((e) => e.id === user?.uid)?.userClockIn
  const hoursToStart = (startsAt - Date.now()) / 3600000
  const canWithdraw = isBooked && shift.status === 'active' && !clockedIn && hoursToStart > (isConfirmed ? 24 : 0)
  const tooLateToWithdraw = isBooked && shift.status === 'active' && !clockedIn && isConfirmed && hoursToStart > 0 && hoursToStart <= 24

  const spotsLeft = (shift.number_of_needed_employee ?? 0) - (shift.approvedCount ?? shift.approvedEmployee?.length ?? 0)
  const isFull = spotsLeft <= 0 && !isBooked

  const details = [
    { label: 'Date', value: shift.shiftDate, icon: Calendar },
    { label: 'Hours', value: `${shift.clockIn} - ${shift.clockOut}`, icon: Clock },
    { label: 'Location', value: `${shift.shiftLocation}, ${shift.shiftPostCode}`, icon: MapPin },
    { label: 'Spots', value: `${shift.approvedCount ?? shift.approvedEmployee?.length ?? 0}/${shift.number_of_needed_employee} filled`, icon: Users },
  ]
  const requirements = [
    'Right to work in UK',
    'Steel-toe cap boots',
    'Hi-vis vest (provided)',
    'Manual handling experience',
  ]

  return (
    <div className="min-h-full bg-background">
      <div className="relative bg-card px-5 pb-6 pt-4">
        <button onClick={onBack} className="mb-4 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <ArrowLeft size={16} />
          Back
        </button>
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-xl font-bold text-accent-foreground">
            {(shift.client || 'GHS').slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-foreground">{shift.category || 'Shift'}</h1>
            <p className="text-sm text-muted-foreground">{shift.client}</p>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-5 py-4">
         {isBooked && <button
          onClick={() => !isBooked && !isFull && onBook(shift)}
          disabled={isBooked || isFull}
          className={`w-full rounded-2xl py-4 font-display text-base font-bold transition-all ${
            isBooked
              ? 'flex items-center justify-center gap-2 bg-secondary text-primary'
              : isFull
                ? 'bg-muted text-muted-foreground'
                : 'bg-primary text-primary-foreground active:scale-[0.98]'
          }`}
        >
          {isBooked ? (
            <>
              <Check size={18} /> Shift Booked
            </>
          ) : isFull ? (
            'Shift Full'
          ) : (
            'Claim This Shift'
          )}
        </button>}
        { isBooked && <div
          className={`w-full rounded-2xl py-4 font-display text-base font-bold transition-all ${
            isConfirmed
              ? 'flex items-center justify-center gap-2 bg-secondary text-primary'
              : 'flex items-center justify-center gap-2 bg-red-700 text-primary-foreground active:scale-[0.98]'
          }`}
        >
          {isConfirmed ? (
            <>
              <Check size={18} /> Shift Confirmed by Admin
            </>
          ) : (
            <>
              <X size={18} /> Shift Not Yet Confirmed by Admin
            </>
          )}
        </div>}
        { isConfirmed && <ClockIn key={shift.id} shift={shift} user={user} startTime={shift.clockIn} endTime={shift.clockOut} onClockIn={onClockChange} onClockOut={onClockChange} />}

        <div className="grid grid-cols-2 gap-4 rounded-2xl bg-card p-4">
          {details.map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <div className="mb-0.5 flex items-center gap-1.5 text-muted-foreground">
                <Icon size={12} />
                <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>
              </div>
              <p className="text-sm font-semibold text-foreground">{value}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-secondary p-4">
          <h3 className="mb-3 font-display text-sm font-bold text-foreground">Pay Breakdown</h3>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Hourly rate</span>
              <span className="font-semibold text-foreground">£{(shift.hourlyRate ?? 0).toFixed(2)}/hr</span>
            </div>
            {(shift.breakMinutes ?? 0) > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Break</span>
                <span className="font-semibold text-foreground">
                  {shift.breakMinutes} min, {shift.breakPaid === false ? 'unpaid' : 'paid'}
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Paid hours</span>
              <span className="font-semibold text-foreground">
                {formatHours((shift.regularHours ?? 0) * 60 - (shift.breakPaid === false ? shift.breakMinutes ?? 0 : 0))}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-2">
              <span className="font-bold text-foreground">Total (est.)</span>
              <span className="text-lg font-bold text-primary">£{(shift.shiftPay ?? 0).toFixed(2)}</span>
            </div>
          </div>
        </div>

        {shift.notes && (
          <div className="rounded-2xl bg-card p-4">
            <h3 className="mb-2 font-display text-sm font-bold text-foreground">Shift Notes</h3>
            <p className="text-sm text-muted-foreground">{shift.notes}</p>
          </div>
        )}

        <div className="rounded-2xl bg-card p-4">
          <h3 className="mb-3 font-display text-sm font-bold text-foreground">Requirements</h3>
          {requirements.map((req) => (
            <div key={req} className="flex items-center gap-2.5 py-1.5">
              <CheckCircle size={14} className="shrink-0 text-primary" />
              <span className="text-sm text-foreground">{req}</span>
            </div>
          ))}
        </div>

        {bookingError && (
          <p className="rounded-xl bg-destructive/10 px-4 py-2.5 text-center text-sm font-medium text-destructive">
            {bookingError}
          </p>
        )}

       {!isBooked && <button
          onClick={() => !isBooked && !isFull && onBook(shift)}
          disabled={isBooked || isFull}
          className={`w-full rounded-2xl py-4 font-display text-base font-bold transition-all ${
            isBooked
              ? 'flex items-center justify-center gap-2 bg-secondary text-primary'
              : isFull
                ? 'bg-muted text-muted-foreground'
                : 'bg-primary text-primary-foreground active:scale-[0.98]'
          }`}
        >
          {isBooked ? (
            <>
              <Check size={18} /> Shift Booked
            </>
          ) : isFull ? (
            'Shift Full'
          ) : (
            'Claim This Shift'
          )}
        </button>}
        {canWithdraw &&
          (confirmWithdraw ? (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
              <p className="text-sm font-semibold text-foreground">
                {isConfirmed ? 'Drop out of this shift?' : 'Withdraw your application?'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {isConfirmed
                  ? 'Gilead will see that you withdrew, and your spot will be offered to someone else.'
                  : 'You can apply again later if there are still spots.'}
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => setConfirmWithdraw(false)}
                  disabled={withdrawing}
                  className="flex-1 rounded-xl border border-border py-2.5 text-sm font-semibold text-foreground"
                >
                  Keep it
                </button>
                <button
                  onClick={async () => {
                    setWithdrawing(true)
                    await onWithdraw(shift)
                    setWithdrawing(false)
                    setConfirmWithdraw(false)
                  }}
                  disabled={withdrawing}
                  className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {withdrawing ? 'Withdrawing…' : 'Withdraw'}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmWithdraw(true)}
              className="w-full rounded-2xl border border-destructive/40 py-3.5 font-display text-sm font-bold text-destructive"
            >
              {isConfirmed ? 'Withdraw from shift' : 'Withdraw application'}
            </button>
          ))}
        <p className="pb-4 text-center text-xs text-muted-foreground">
          {tooLateToWithdraw
            ? "It's less than 24 hours until this shift starts. If you can't make it, please call Gilead."
            : 'Once confirmed, you can withdraw up to 24 hours before the shift starts.'}
        </p>
      </div>
    </div>
  )
}
