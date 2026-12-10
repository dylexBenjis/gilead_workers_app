'use client'

import { useMemo, useState } from 'react'
import { Filter, Search } from 'lucide-react'
import { GileadMark } from '../gilead-logo'
import { ShiftCard } from '../shift-card'
import { categories } from '@/lib/job-data'
import { ShiftProps } from '@/lib/schemas/shift_schema'
import { byDistance } from '@/lib/sort-shifts'

export function ShiftsTab({
  shifts,
  loading,
  onShiftPress,
  bookedIds,
}: {
  shifts: ShiftProps[]
  loading?: boolean
  onShiftPress: (s: ShiftProps) => void
  bookedIds: Set<string>
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return byDistance(shifts).filter((s) => {
      const matchesCategory = category === 'All' || s.category === category
      const matchesQuery =
        !q ||
        [s.client, s.category, s.shiftLocation].filter(Boolean).some((f) => String(f).toLowerCase().includes(q))
      return matchesCategory && matchesQuery
    })
  }, [shifts, query, category])

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="flex flex-col sticky top-0 z-10 bg-card px-5 pb-4 pt-[calc(0.75rem+var(--safe-top))]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GileadMark size={28} />
            <h1 className="font-display text-xl font-bold text-foreground">Find Shifts</h1>
          </div>
        </div>

        <div className="mb-3 flex items-center gap-2 rounded-xl bg-input-background px-3 py-2.5">
          <Search size={15} className="shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search roles, companies…"
            className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                category === cat ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 px-5 py-4">
        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading shifts…</p>
        ) : (
          <>
            <p className="text-xs font-medium text-muted-foreground">
              {filtered.length} shift{filtered.length !== 1 ? 's' : ''} available
            </p>
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No shifts match your search.</p>
            ) : (
              filtered.map((shift) => (
                <ShiftCard
                  key={shift.id}
                  shift={shift}
                  onPress={() => onShiftPress(shift)}
                  isBooked={!!shift.id && bookedIds.has(shift.id)}
                />
              ))
            )}
          </>
        )}
      </div>
    </div>
  )
}
