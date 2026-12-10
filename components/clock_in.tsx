import { API_BASE_URL } from "@/lib/config";
import { useEffect, useState } from "react";
import { User } from 'firebase/auth'
import { getCurrentFix, type Fix } from "@/lib/location";

 
type ClockInProps = {
  startTime?: string // "HH:MM"
  endTime?: string // "HH:MM"
  shift?: any
  user: User | null// Replace 'any' with the actual type for the user object
  onClockIn?: (at: Date) => void
  onClockOut?: (at: Date) => void
}
 
const DAY = 24 * 60
 
function toMinutes(time?: string): number | null {
  if (!time) return null
  const [h, m] = time.split(":").map(Number)
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return null
  return h * 60 + m
}
 
function getProgress(startTime: string | undefined, endTime: string | undefined, now: Date): number {
  const startM = toMinutes(startTime)
  let endM = toMinutes(endTime)
  if (startM === null || endM === null) return 0
 
  if (endM <= startM) endM += DAY // shift runs past midnight
 
  let nowM = now.getHours() * 60 + now.getMinutes()
  // After midnight on an overnight shift, move "now" onto the next day too
  if (nowM < startM && nowM + DAY <= endM) nowM += DAY
 
  const total = endM - startM
  const elapsed = Math.min(Math.max(nowM - startM, 0), total)
  return (elapsed / total) * 100
}


// saved times are UTC, so show them in the phone's local time, e.g. "09:00"
function formatTime(at: Date) {
  return at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

// e.g. 492 minutes -> "8h 12m", 45 -> "45m"
function formatDuration(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  return `${hours}h ${String(minutes).padStart(2, "0")}m`
}

// scheduled length from the shift's start/end times ("09:00"-"17:00" -> 480)
function scheduledMinutes(startTime?: string, endTime?: string) {
  const start = toMinutes(startTime)
  let end = toMinutes(endTime)
  if (start === null || end === null) return null
  if (end <= start) end += DAY // overnight
  return end - start
}

// "Fri 6 Nov"
function formatShiftDate(shiftDate?: string) {
  if (!shiftDate) return ""
  const d = new Date(`${shiftDate}T12:00:00`)
  return Number.isNaN(d.getTime())
    ? shiftDate
    : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
}

export default function ClockIn({shift, startTime, endTime, onClockIn, onClockOut, user }: ClockInProps) {
  const [now, setNow] = useState(new Date());
  // pick up any clock in/out already saved for this worker, so a reload doesn't reset the card
  const saved = shift?.approvedEmployee?.find((e: any) => e.id === user?.uid)
  const [clockedIn, setClockedIn] = useState(!!saved?.userClockIn && !saved?.userClockOut);
  const [clockOutAt, setClockOutAt] = useState<Date | null>(saved?.userClockOut ? new Date(saved.userClockOut) : null);
  const [clockInAt, setClockInAt] = useState<Date | null>(saved?.userClockIn ? new Date(saved.userClockIn) : null);
  const hasClockedIn = !!clockInAt
  // minutes worked, as calculated and saved by the server at clock-out
  const [totalWorkTime, setTotalWorkTime] = useState<number | null>(saved?.userTotalWorkTime ?? null);
  const [currentDate, setCurrentDate] = useState(false);
  const [check_if_shift_has_started, setCheck_if_shift_has_started] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const grace = 15 * 60 * 1000 // allow clocking in 15 mins early and out 15 mins late

  //check if current date is the same as the shift date, if so show the clock in button component, else hide it
  useEffect(() => {
    const shiftDate = new Date(shift?.shiftDate);
    const shiftStartTime = new Date(`${shift?.shiftDate}T${startTime}`).getTime();
    const shiftEndTime = shiftStartTime + (shift?.regularHours * 3.6 * 1000000);
    // the grace window also covers a shift starting just after midnight, clocked into the night before
    if (shiftDate.toDateString() === now.toDateString() || (now.getTime() >= shiftStartTime - grace && now.getTime() <= shiftEndTime + grace)) {
      setCurrentDate(true);
    } else {
      setCurrentDate(false);
    }
  }, [shift?.shiftDate, startTime, now]);

  //check if the shift has started, if so show the clock in button component, else blur it out and disable it
  useEffect(() => {
    const shiftStartTime = new Date(`${shift?.shiftDate}T${startTime}`).getTime();
    const shiftEndTime = shiftStartTime + (shift?.regularHours * 3.6 * 1000000); // convert hours to milliseconds
    if (now.getTime() >= shiftStartTime - grace && now.getTime() <= shiftEndTime + grace) {
      setCheck_if_shift_has_started(true);
    } else {
      setCheck_if_shift_has_started(false);
    }
  }, [shift?.shiftDate, startTime, now]);

  const clockedOut = !clockedIn && !!clockOutAt
  // the shift (plus the 15 min clock-out window) is over
  const shiftOver = (() => {
    const start = new Date(`${shift?.shiftDate}T${startTime}`).getTime()
    const length = scheduledMinutes(startTime, endTime)
    return !Number.isNaN(start) && length !== null && now.getTime() > start + length * 60000 + grace
  })()
  const cancelled = shift?.status === "cancelled"
  // the shift closed (server or admin) or its time is up, and they never clocked in
  const missed = !hasClockedIn && !cancelled && (shiftOver || shift?.status === "completed" || shift?.status === "incomplete")
  // clocking out stays available after the window closes, so a worker who forgot isn't stuck
  const canClick = !busy && !clockedOut && (clockedIn || (check_if_shift_has_started && shift?.status === "active"))

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000 * 30);
    return () => clearInterval(id);
  }, []);

  // stays at 0 until the worker clocks in, then measures from the scheduled start, so a late
  // clock-in starts part way along; after clock-out it freezes at the clock-out time
  const progress = hasClockedIn ? getProgress(startTime, endTime, clockOutAt ?? now) : 0
 

  const handleClick = async () => {
    if (!user || !canClick) return
    const next = !clockedIn // true = clocking in, false = clocking out
    setBusy(true)
    setError(null)

    // Where the worker is right now. Clocking in needs it (the server checks they're at the site);
    // clocking out sends it if available but never blocks, so a worker who has left can still clock out.
    let location: Fix | undefined
    try {
      location = await getCurrentFix({ precise: true })
    } catch (e: any) {
      if (next) {
        setError(e?.message ?? "Couldn't get your location. Turn on Location Services and try again.")
        setBusy(false)
        return
      }
    }

    //update the shift record with the actual clock in and clock out time. The server takes the time
    // from its own clock, and only counts time inside the scheduled shift towards the total
    let data: any = {}
    try {
      const res = await fetch(`${API_BASE_URL}/api/user_clockin_clockout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({
          shiftId: shift?.id,
          action: next ? 'clockIn' : 'clockOut',
          location,
        }),
      })
      data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Could not update your clock in/out. Please try again.')
        return // leave the button as it was
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
      return
    } finally {
      setBusy(false)
    }

    const recorded = new Date(data.time ?? Date.now())
    setClockedIn(next)
    if (next) {
      setClockInAt(recorded)
      setClockOutAt(null)
      onClockIn?.(recorded)
    } else {
      setClockOutAt(recorded)
      setTotalWorkTime(data.userTotalWorkTime ?? null)
      onClockOut?.(recorded)
    }
  };

  const scheduled = scheduledMinutes(startTime, endTime)

  // ---- After the shift: what the worker actually did ----
  // hours set by Gilead after the shift (e.g. phone died) replace the clocked figure
  const adjusted = saved?.adjusted as { minutes: number; note: string } | undefined
  if ((clockedOut && clockInAt && clockOutAt) || (adjusted && adjusted.minutes > 0)) {
    // the server counts only time inside the scheduled hours; for older clock-outs it didn't save
    // a figure for, apply the same rule here (same as the Earnings tab)
    const hasTimes = !!(clockInAt && clockOutAt)
    const onSite = clockInAt && clockOutAt ? Math.max(0, Math.floor((clockOutAt.getTime() - clockInAt.getTime()) / 60000)) : 0
    const scheduledStart = new Date(`${shift?.shiftDate}T${startTime}`).getTime()
    const worked =
      adjusted?.minutes ??
      totalWorkTime ??
      (hasTimes && scheduled !== null && !Number.isNaN(scheduledStart)
        ? Math.max(
            0,
            Math.floor(
              (Math.min(clockOutAt.getTime(), scheduledStart + scheduled * 60000) -
                Math.max(clockInAt.getTime(), scheduledStart)) /
                60000,
            ),
          )
        : onSite)
    // hours worked already has any unpaid break taken off, so compare against the paid time
    const unpaidBreak = shift?.breakPaid === false ? shift?.breakMinutes ?? 0 : 0
    const paidScheduled = scheduled !== null ? Math.max(0, scheduled - unpaidBreak) : null
    const pct = paidScheduled ? Math.min(100, Math.round((worked / paidScheduled) * 100)) : null
    return (
      <div className="flex w-full flex-col gap-4 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-gray-900">Shift complete</p>
            <p className="text-xs text-gray-500">{formatShiftDate(shift?.shiftDate)} · {startTime}–{endTime}</p>
          </div>
          <span className="rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-bold text-green-600">Completed</span>
        </div>

        <div className="rounded-lg bg-gray-50 p-4 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Hours worked</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{formatDuration(worked)}</p>
          {scheduled !== null && (
            <p className="mt-1 text-xs text-gray-500">
              of {formatDuration(paidScheduled ?? scheduled)} {unpaidBreak ? "paid time" : "scheduled"}{pct !== null ? ` · ${pct}%` : ""}
              {unpaidBreak > 0 && <span className="block">{unpaidBreak} min unpaid break taken off</span>}
            </p>
          )}
          {scheduled !== null && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-200">
              <div className="h-full rounded-full bg-green-500" style={{ width: `${pct ?? 0}%` }} />
            </div>
          )}
        </div>

        {hasTimes && <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Clocked in</p>
            <p className="text-sm font-semibold text-gray-800">{formatTime(clockInAt!)}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Clocked out</p>
            <p className="text-sm font-semibold text-gray-800">{formatTime(clockOutAt!)}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Time on site</p>
            <p className="text-sm font-semibold text-gray-800">{formatDuration(onSite)}</p>
          </div>
        </div>}

        {adjusted && (
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
            Hours adjusted by Gilead: {adjusted.note}
          </p>
        )}

        {saved?.autoClockOut && (
          <p className="text-xs text-amber-700">
            You didn&apos;t clock out, so you were clocked out automatically
            {shift?.status === "cancelled" ? " when the shift was cancelled." : " at the end of the shift."}
          </p>
        )}

        {hasTimes && !adjusted && onSite !== worked && (
          <p className="text-xs text-gray-500">
            Only time within your scheduled hours ({startTime}–{endTime}) counts as hours worked
            {unpaidBreak > 0 ? `, less the ${unpaidBreak} min unpaid break` : ""}.
          </p>
        )}
      </div>
    )
  }

  // ---- Called off: nothing to attend ----
  if (cancelled && !hasClockedIn) {
    return (
      <div className="flex w-full flex-col gap-1 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-gray-900">Shift cancelled</p>
          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-bold text-gray-600">Cancelled</span>
        </div>
        <p className="text-xs text-gray-500">
          {formatShiftDate(shift?.shiftDate)} · {startTime}–{endTime}. This shift has been called off, so you don&apos;t need to attend.
        </p>
      </div>
    )
  }

  // ---- Assigned, but the shift ended without a clock-in ----
  if (missed) {
    return (
      <div className="flex w-full flex-col gap-1 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-gray-900">No clock-in recorded</p>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">Incomplete</span>
        </div>
        <p className="text-xs text-gray-500">
          {formatShiftDate(shift?.shiftDate)} · {startTime}–{endTime}. If you worked this shift, contact Gilead so your hours can be added.
        </p>
      </div>
    )
  }

  return (
  <>
   { (currentDate || clockedIn) && <div className="flex w-full  flex-col gap-3 rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex justify-between text-sm font-semibold text-gray-700">
        <span>{startTime}</span>
        <span>{endTime}</span>
      </div>

      <div
        className="h-2.5 overflow-hidden rounded-full bg-gray-200"
        role="progressbar"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
        <p>{Math.round(progress)}%</p>
      <button
        onClick={handleClick}
        disabled={!canClick}
        className={`mt-5 rounded-lg px-4 py-3 text-[15px] font-semibold text-white transition-colors ${
          !canClick ? "bg-gray-400 cursor-not-allowed" : clockedIn ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"
        }`}
      >
        {busy ? (clockedIn ? "Saving..." : "Checking location...") : clockedOut ? "Clocked out" : clockedIn ? "Clock out" : "Clock in"}
      </button>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
    </div>}
    </>
  );
}