export const DEMO_NOW = '2027-01-18T10:00:00+09:00'
export const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000
export const DAY_MS = 24 * 60 * 60 * 1000

export interface Clock {
  now(): string
}

export function createClock(query: string | URLSearchParams = ''): Clock {
  const params = typeof query === 'string' ? new URLSearchParams(query) : query
  const value = params.get('now')?.replace(/ (?=\d{2}:\d{2}$)/, '+')
  const valid = value && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && Number.isFinite(Date.parse(value))
  const iso = valid ? value : DEMO_NOW
  return { now: () => iso }
}

export function dateInSeoul(iso: string): string {
  return new Date(Date.parse(iso) + SEOUL_OFFSET_MS).toISOString().slice(0, 10)
}

export function today(clock: Clock): string {
  return dateInSeoul(clock.now())
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

export function atTime(date: string, hour: number, minute = 0): string {
  return `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}+09:00`
}
