import type { ShiftProps } from '@/lib/schemas/shift_schema'

// Where a shift stands for the signed-in worker. Decided from what actually happened
// (their clock in/out times) rather than the shift's status alone: an admin may never
// mark a shift "completed", but once the worker clocks out it's done for them.
export type MyShiftState =
  | 'pending' // applied, not assigned yet
  | 'confirmed' // assigned, not started
  | 'in_progress' // clocked in, not clocked out (stays upcoming so they can clock out)
  | 'completed' // clocked out
  | 'missed' // assigned but the shift ended without them clocking in (shown as "Incomplete")
  | 'not_assigned' // applied but the shift ended without them being picked
  | 'cancelled'

export const isPastState = (s: MyShiftState) =>
  s === 'completed' || s === 'missed' || s === 'not_assigned' || s === 'cancelled'

// Shift times are UK wall-clock times; workers' phones are in the UK, so local time matches.
function at(shiftDate: string, time: string) {
  return new Date(`${shiftDate}T${time}`)
}

export function shiftStartTime(shift: ShiftProps) {
  return shift.shiftDate && shift.clockIn ? at(shift.shiftDate, shift.clockIn).getTime() : NaN
}

export function shiftEndTime(shift: ShiftProps) {
  if (!shift.shiftDate || !shift.clockIn || !shift.clockOut) return NaN
  const start = at(shift.shiftDate, shift.clockIn)
  const end = at(shift.shiftDate, shift.clockOut)
  if (end <= start) end.setDate(end.getDate() + 1) // overnight shift
  return end.getTime()
}

export function myShiftState(shift: ShiftProps, uid: string, now = Date.now()): MyShiftState {
  const entry = shift.approvedEmployee?.find((e) => e.id === uid)
  // set when the shift closed, or by an admin correcting their hours
  if (entry?.attendance === 'completed') return 'completed'
  if (entry?.attendance === 'incomplete') return 'missed'
  if (entry?.userClockOut) return 'completed'
  if (entry?.userClockIn) {
    // forgot to clock out: once the clock-out window (15 min after the end) has closed, it's done
    const windowClosed = shiftEndTime(shift) + 15 * 60 * 1000 < now
    return shift.status !== 'active' || windowClosed ? 'completed' : 'in_progress'
  }

  if (shift.status === 'cancelled') return 'cancelled'

  // closed by the server (15 min after the end) or by an admin, or simply past its end time
  const over =
    shift.status === 'completed' || shift.status === 'incomplete' || entry?.attendance === 'incomplete' || shiftEndTime(shift) < now
  if (entry) return over ? 'missed' : 'confirmed'
  return over ? 'not_assigned' : 'pending'
}

// The worker's own shifts split into upcoming (soonest first) and past (most recent first).
export function splitMyShifts(shifts: ShiftProps[], uid: string | undefined, now = Date.now()) {
  if (!uid) return { upcoming: [], past: [] }
  const mine = shifts
    .filter((s) => s.appliedEmployee?.includes(uid) || s.approvedEmployee?.some((e) => e.id === uid))
    .map((shift) => ({ shift, state: myShiftState(shift, uid, now) }))
  const upcoming = mine
    .filter((m) => !isPastState(m.state))
    .sort((a, b) => shiftStartTime(a.shift) - shiftStartTime(b.shift))
  const past = mine
    .filter((m) => isPastState(m.state))
    .sort((a, b) => shiftStartTime(b.shift) - shiftStartTime(a.shift))
  return { upcoming, past }
}
