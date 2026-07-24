import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function today(): string {
  return new Date().toLocaleDateString('en-CA') // YYYY-MM-DD in local time
}

export function formatTime(d: Date): string {
  return d.toTimeString().slice(0, 5) // HH:MM
}

/** Working days between two YYYY-MM-DD dates (Mon-Fri inclusive) */
export function workingDaysBetween(start: string, end: string): number {
  const s = new Date(start), e = new Date(end)
  let n = 0
  const c = new Date(s)
  while (c <= e) {
    const d = c.getDay()
    if (d !== 0 && d !== 6) n++
    c.setDate(c.getDate() + 1)
  }
  return n
}

/** Minutes between two 'HH:MM' strings */
export function minutesBetween(a: string, b: string): number {
  const [ah, am] = a.split(':').map(Number)
  const [bh, bm] = b.split(':').map(Number)
  return (bh * 60 + bm) - (ah * 60 + am)
}

/** Haversine distance in metres */
export function haversineMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const toRad = (d: number) => d * Math.PI / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function datesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return s1 <= e2 && e1 >= s2
}

export function formatDuration(mins: number): string {
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}
