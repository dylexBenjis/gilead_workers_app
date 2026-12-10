'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle, ChevronLeft, ChevronRight, Clock, PoundSterling, TrendingUp } from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import type { ShiftProps } from '@/lib/schemas/shift_schema'
import {
  expectedEarnings,
  formatHours,
  formatMoney,
  totals,
  weekSummaries,
  workedShifts,
} from '@/lib/earnings'

export function EarningsTab({
  shifts,
  userId,
  onShiftPress,
}: {
  shifts: ShiftProps[]
  userId?: string
  onShiftPress: (s: ShiftProps) => void
}) {
  const data = useMemo(() => {
    const now = new Date()
    const worked = workedShifts(shifts, userId) // most recent first
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    return {
      worked,
      month: totals(worked.filter((w) => w.date.getTime() >= monthStart)),
      allTime: totals(worked),
      weeks: weekSummaries(worked, now), // oldest first, ends with this week
      expected: expectedEarnings(shifts, userId),
    }
  }, [shifts, userId])

  const { worked, month, allTime, weeks, expected } = data
  const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' })

  // ---- Week carousel: swipe (or use the arrows / chart bars) through every week ----
  const scroller = useRef<HTMLDivElement>(null)
  const [weekIndex, setWeekIndex] = useState(weeks.length - 1)

  // open on this week (the last card)
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
    setWeekIndex(weeks.length - 1)
  }, [weeks.length])

  function goToWeek(i: number) {
    const el = scroller.current
    if (!el) return
    const clamped = Math.max(0, Math.min(weeks.length - 1, i))
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' })
  }

  // keep weekIndex in step with the swipe position
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const onScroll = () => setWeekIndex(Math.round(el.scrollLeft / el.clientWidth))
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  // chart: the 8 weeks ending at the week being viewed
  const chartEnd = Math.max(weekIndex, Math.min(7, weeks.length - 1))
  const chartWeeks = weeks.slice(Math.max(0, chartEnd - 7), chartEnd + 1)
  const chartOffset = Math.max(0, chartEnd - 7)

  const stats = [
    { label: `Earned in ${monthName}`, value: formatMoney(month.earned), icon: TrendingUp },
    { label: `Hours in ${monthName}`, value: formatHours(month.minutes), icon: Clock },
    { label: 'Avg. hourly rate', value: allTime.avgRate ? formatMoney(allTime.avgRate) : '—', icon: PoundSterling },
    { label: 'Shifts completed', value: String(allTime.shifts), icon: CheckCircle },
  ]

  return (
    <div className="bg-background">
      <div className="bg-card px-5 pb-5 pt-3">
        <h1 className="mb-4 font-display text-xl font-bold text-foreground">Earnings</h1>
        <div className="relative">
          <div
            ref={scroller}
            className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl scrollbar-hide"
            aria-label="Earnings by week, swipe to see other weeks"
          >
            {weeks.map((w, i) => {
              const isThisWeek = i === weeks.length - 1
              return (
                <div
                  key={w.start.getTime()}
                  className="w-full shrink-0 snap-center bg-accent p-5 text-accent-foreground"
                  aria-hidden={i !== weekIndex}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-widest opacity-70">{w.label}</p>
                    <p className="text-xs opacity-60">{w.range}</p>
                  </div>
                  <p className="font-display text-4xl font-bold">{formatMoney(w.earned)}</p>
                  <p className="mt-1 text-sm opacity-70">
                    {w.minutes > 0
                      ? `${formatHours(w.minutes)} worked · ${w.shifts} shift${w.shifts === 1 ? '' : 's'}`
                      : isThisWeek
                        ? 'No hours worked yet this week'
                        : 'No hours worked this week'}
                  </p>
                  {isThisWeek && (
                    <p className="mt-0.5 text-sm opacity-70">
                      {expected.count > 0
                        ? `${formatMoney(expected.amount)} expected from ${expected.count} booked shift${expected.count === 1 ? '' : 's'}`
                        : 'No booked shifts coming up'}
                    </p>
                  )}
                </div>
              )
            })}
          </div>

          {/* arrows (swiping works too) */}
          <div className="mt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => goToWeek(weekIndex - 1)}
              disabled={weekIndex <= 0}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground disabled:opacity-30"
              aria-label="Previous week"
            >
              <ChevronLeft size={14} /> Earlier
            </button>
            <span className="text-[11px] text-muted-foreground">Swipe to see other weeks</span>
            <button
              type="button"
              onClick={() => goToWeek(weekIndex + 1)}
              disabled={weekIndex >= weeks.length - 1}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground disabled:opacity-30"
              aria-label="Next week"
            >
              Later <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-5 px-5 py-4">
        <div className="rounded-2xl bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-foreground">Weekly Earnings</h2>
            <span className="text-xs text-muted-foreground">Tap a week to view it</span>
          </div>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={chartWeeks} barSize={22}>
              <XAxis
                dataKey="short"
                axisLine={false}
                tickLine={false}
                interval={0}
                tick={{ fontSize: 10, fill: '#64748b', fontWeight: 500 }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(0,200,150,0.06)' }}
                contentStyle={{
                  background: '#ffffff',
                  border: '1px solid rgba(0,0,0,0.08)',
                  borderRadius: 12,
                  fontSize: 12,
                  fontWeight: 600,
                }}
                labelFormatter={(w) => `Week of ${w}`}
                formatter={(v) => [formatMoney(Number(v)), 'Earned']}
              />
              <Bar
                dataKey="earned"
                radius={[6, 6, 0, 0]}
                minPointSize={3}
                onClick={(_, i) => goToWeek(chartOffset + i)}
                style={{ cursor: 'pointer' }}
              >
                {chartWeeks.map((w, i) => (
                  <Cell key={w.start.getTime()} fill={chartOffset + i === weekIndex ? '#00c896' : '#a7e9d6'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {stats.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-4">
              <Icon size={16} className="mb-2 text-primary" />
              <p className="font-display text-xl font-bold text-foreground">{value}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-card p-4">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-foreground">Worked Shifts</h2>
            {allTime.earned > 0 && (
              <span className="text-xs text-muted-foreground">{formatMoney(allTime.earned)} total</span>
            )}
          </div>
          {worked.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Shifts you clock in and out of will show here with what you earned.
            </p>
          )}
          {worked.map((w) => (
            <button
              key={w.shift.id}
              type="button"
              onClick={() => onShiftPress(w.shift)}
              className="flex w-full items-center justify-between border-b border-border py-2.5 text-left last:border-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {w.shift.client || w.shift.category || 'Shift'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {w.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                  {' · '}
                  {w.minutes != null ? `${formatHours(w.minutes)} × ${formatMoney(w.rate)}/hr` : 'No clock-out recorded'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={`text-sm font-bold ${w.minutes != null ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {w.minutes != null ? formatMoney(w.earned) : '—'}
                </span>
                <ChevronRight size={14} className="text-muted-foreground" />
              </div>
            </button>
          ))}
        </div>

        <p className="px-1 text-center text-[11px] text-muted-foreground">
          Earnings are your clocked hours (within the scheduled times) × the shift&apos;s hourly rate. Final pay is
          confirmed by Gilead.
        </p>
      </div>
    </div>
  )
}
