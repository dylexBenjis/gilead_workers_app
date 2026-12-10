import type { ShiftProps } from '@/lib/schemas/shift_schema'
import { splitMyShifts, shiftEndTime, shiftStartTime } from '@/lib/my-shifts'

// What a worker has earned, worked out from their own clock records:
//   earned = shift hourly rate × hours worked
// "hours worked" is userTotalWorkTime, saved by the server at clock-out, which only counts
// time inside the scheduled hours. Shifts with no clock-out yet have no hours, so they're
// listed as awaiting hours rather than guessed.

export type WorkedShift = {
  shift: ShiftProps
  date: Date // shift start
  minutes: number | null // null = no clock-out recorded yet
  rate: number
  earned: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

// Minutes that count as worked: the server's figure, or for shifts clocked out before the server
// saved one, the same rule worked out here (overlap of clock in-out with the scheduled hours).
function countedMinutes(
  shift: ShiftProps,
  entry?: { userClockIn?: string; userClockOut?: string; userTotalWorkTime?: number; adjusted?: { minutes: number } },
) {
  if (entry?.adjusted) return entry.adjusted.minutes // corrected by Gilead
  if (!entry?.userClockIn || !entry.userClockOut) return null
  if (entry.userTotalWorkTime != null) return entry.userTotalWorkTime
  const from = Math.max(new Date(entry.userClockIn).getTime(), shiftStartTime(shift))
  const to = Math.min(new Date(entry.userClockOut).getTime(), shiftEndTime(shift))
  if (Number.isNaN(from) || Number.isNaN(to)) return null
  const unpaidBreak = shift.breakPaid === false ? shift.breakMinutes ?? 0 : 0
  return Math.max(0, Math.floor((to - from) / 60000) - unpaidBreak)
}

export function workedShifts(shifts: ShiftProps[], uid: string | undefined): WorkedShift[] {
  if (!uid) return []
  return splitMyShifts(shifts, uid)
    .past.filter((p) => p.state === 'completed')
    .map(({ shift }) => {
      const entry = shift.approvedEmployee?.find((e) => e.id === uid)
      const minutes = countedMinutes(shift, entry)
      const rate = shift.hourlyRate ?? 0
      return {
        shift,
        date: new Date(shiftStartTime(shift)),
        minutes,
        rate,
        earned: minutes == null ? 0 : round2((rate * minutes) / 60),
      }
    })
}

// Pay the worker can expect from shifts they're confirmed on and haven't worked yet
export function expectedEarnings(shifts: ShiftProps[], uid: string | undefined) {
  if (!uid) return { amount: 0, count: 0 }
  const confirmed = splitMyShifts(shifts, uid).upcoming.filter((u) => u.state === 'confirmed' || u.state === 'in_progress')
  return { amount: round2(confirmed.reduce((sum, u) => sum + (u.shift.shiftPay ?? 0), 0)), count: confirmed.length }
}

// Monday 00:00 of the week containing `d` (UK weeks start on Monday)
export function startOfWeek(d: Date) {
  const s = new Date(d)
  s.setHours(0, 0, 0, 0)
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7))
  return s
}

export function totals(list: WorkedShift[]) {
  const counted = list.filter((w) => w.minutes != null)
  const earned = round2(counted.reduce((s, w) => s + w.earned, 0))
  const minutes = counted.reduce((s, w) => s + (w.minutes ?? 0), 0)
  return { earned, minutes, shifts: list.length, avgRate: minutes > 0 ? round2(earned / (minutes / 60)) : 0 }
}

export type WeekSummary = {
  start: Date // Monday 00:00
  label: string // "This week" / "Last week" / "Week of 2 Nov"
  range: string // "2 Nov – 8 Nov"
  short: string // "2 Nov", for chart axes
  earned: number
  minutes: number
  shifts: number
}

// One entry per week from the worker's first worked shift (or at least `minWeeks` back) to this
// week, oldest first, so the Earnings carousel can be swiped through every week.
export function weekSummaries(list: WorkedShift[], now = new Date(), minWeeks = 8): WeekSummary[] {
  const DAY = 24 * 60 * 60 * 1000
  const thisWeek = startOfWeek(now)
  const first = list.reduce((min, w) => Math.min(min, startOfWeek(w.date).getTime()), thisWeek.getTime())
  const count = Math.max(minWeeks, Math.round((thisWeek.getTime() - first) / (7 * DAY)) + 1)
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

  return Array.from({ length: count }, (_, i) => {
    const start = new Date(thisWeek)
    start.setDate(start.getDate() - (count - 1 - i) * 7) // calendar days, safe across clock changes
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    const inWeek = list.filter((w) => w.date >= start && w.date < end)
    const t = totals(inWeek)
    const weeksAgo = count - 1 - i
    const lastDay = new Date(end.getTime() - DAY)
    return {
      start,
      label: weeksAgo === 0 ? 'This week' : weeksAgo === 1 ? 'Last week' : `Week of ${fmt(start)}`,
      range: `${fmt(start)} – ${fmt(lastDay)}`,
      short: fmt(start),
      earned: t.earned,
      minutes: t.minutes,
      shifts: t.shifts,
    }
  })
}

export const formatMoney = (n: number) =>
  `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// 492 -> "8h 12m", 45 -> "45m"
export function formatHours(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h === 0 ? `${m}m` : `${h}h ${String(m).padStart(2, '0')}m`
}
