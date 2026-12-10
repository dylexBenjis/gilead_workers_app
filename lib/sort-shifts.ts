import type { ShiftProps } from '@/lib/schemas/shift_schema'

// Nearest first when distances are known; shifts without a distance keep their date order at the end.
export function byDistance(shifts: ShiftProps[]) {
  return [...shifts].sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity))
}
