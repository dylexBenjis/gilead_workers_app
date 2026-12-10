'use client'

import { Calendar, Check, Clock, MapPin, Users } from 'lucide-react'
import type { ShiftProps } from '@/lib/schemas/shift_schema'
import { formatMiles } from '@/lib/location'

const LOGO_PALETTE = [
  { bg: '#fff8ec', color: '#c2760a' },
  { bg: '#fff0f0', color: '#b33939' },
  { bg: '#f4efff', color: '#6c3db5' },
  { bg: '#eef3ff', color: '#2a4d8f' },
  { bg: '#edfbf4', color: '#2d6a4f' },
]

function paletteFor(seed: string) {
  const idx = Array.from(seed).reduce((a, c) => a + c.charCodeAt(0), 0) % LOGO_PALETTE.length
  return LOGO_PALETTE[idx]
}

function initialsFor(client?: string) {
  if (!client) return '—'
  return client
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}

export function ShiftCard({
  shift,
  onPress,
  isBooked,
}: {
  shift: ShiftProps
  onPress?: () => void
  isBooked?: boolean
}) {
  const { bg, color } = paletteFor(shift.client || shift.id || 'GHS')
  const spotsLeft = (shift.number_of_needed_employee ?? 0) - (shift.approvedCount ?? shift.approvedEmployee?.length ?? 0)

  return (
    <button
      onClick={onPress}
      className="w-full rounded-2xl border border-border bg-card p-4 text-left transition-all hover:border-primary/30 active:scale-[0.98]"
    >
      <div className="flex items-start gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
          style={{ background: bg, color }}
        >
          {initialsFor(shift.client)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight text-foreground">
                {shift.category || 'Shift'}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{shift.client}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold text-foreground">£{(shift.shiftPay ?? 0).toFixed(2)}</p>
              <p className="text-[11px] font-semibold text-primary">£{(shift.hourlyRate ?? 0).toFixed(2)}/hr</p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Calendar size={11} />
              {shift.shiftDate}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Clock size={11} />
              {shift.clockIn} - {shift.clockOut}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <MapPin size={11} />
              {shift.shiftLocation}
              {shift.distanceM != null && (
                <span className="font-semibold text-primary">· {formatMiles(shift.distanceM)}</span>
              )}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            {isBooked ? (
              <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-primary">
                <Check size={9} /> Booked
              </span>
            ) : spotsLeft <= 0 ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">Full</span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Users size={10} />
                {spotsLeft} spot{spotsLeft !== 1 ? 's' : ''} left
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  )
}
