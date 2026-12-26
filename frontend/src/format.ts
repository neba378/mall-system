import type { Role, ScanResult } from './api'

// Always the cinema's clock, also for somebody who opens the site abroad.
const zone = { timeZone: 'Africa/Addis_Ababa' }

export const money = (cents: number) =>
  cents === 0 ? 'Free' : (cents / 100).toLocaleString('en', { minimumFractionDigits: cents % 100 ? 2 : 0 }) + ' ETB'

export const time = (iso: string) => new Date(iso).toLocaleTimeString('en', { ...zone, hour: 'numeric', minute: '2-digit' })

/** 2026-12-25, for comparing days and for date inputs. */
export const dayKey = (d: string | Date) => new Date(d).toLocaleDateString('en-CA', zone)
export const today = () => dayKey(new Date())
export const plusDays = (key: string, n: number) => dayKey(new Date(Date.parse(key + 'T12:00:00+03:00') + n * 864e5))

export function day(d: string) {
  const key = d.length === 10 ? d : dayKey(d)
  if (key === today()) return 'Today'
  if (key === plusDays(today(), 1)) return 'Tomorrow'
  return new Date(key + 'T12:00:00+03:00').toLocaleDateString('en', { ...zone, weekday: 'short', day: 'numeric', month: 'short' })
}
export const weekday = (key: string) => key === today() ? 'Today' : new Date(key + 'T12:00:00+03:00').toLocaleDateString('en', { ...zone, weekday: 'short' })
export const dayNumber = (key: string) => String(Number(key.slice(8)))

export const when = (iso: string) => `${day(iso)}, ${time(iso)}`

/** 0 to 24 and beyond, for the timeline. */
export const hourOf = (iso: string, key: string) => (Date.parse(iso) - Date.parse(key + 'T00:00:00+03:00')) / 36e5

export const length = (minutes: number) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60 ? (minutes % 60) + ' min' : ''}`.trim()

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

export const homeFor: Record<Role, string> = { customer: '/', manager: '/manage', reception: '/desk', door: '/door' }
export const jobs: Record<Role, string> = { customer: 'Customer', manager: 'Manager', reception: 'Reception', door: 'Door' }

export const scanWords: Record<ScanResult, string> = {
  admitted: 'Let them in', already_used: 'Already used', wrong_show: 'Wrong showing', not_paid: 'Not paid yet', not_valid: 'Cancelled ticket', not_found: 'Unknown ticket',
}
