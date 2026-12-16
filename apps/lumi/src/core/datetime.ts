import { addDays, atTime, today, weekday, type Clock } from './clock'

export interface ParsedDateTime {
  date: string | null
  time: string | null
  start?: string
  end?: string
  allDay: boolean
}

export type RangeCorrection = (start: string, end: string) => string

export function correctDateRange(start: string, end: string): string {
  return Date.parse(end) < Date.parse(start)
    ? `${addDays(end.slice(0, 10), 1)}${end.slice(10)}` : end
}

export const DATE_PATTERN = /오늘|내일|모레|(?:(?:이번|다음)\s*주\s*)?[일월화수목금토]요일|\d{1,2}월\s*\d{1,2}일/g
export const TIME_PATTERN = /(?:(오전|오후|아침|저녁|밤)\s*)?(\d{1,2})시(?:\s*(반|\d{1,2}분))?/g

export function parseDate(text: string, clock: Clock): string | null {
  const base = today(clock)
  if (text.includes('모레')) return addDays(base, 2)
  if (text.includes('내일')) return addDays(base, 1)
  if (text.includes('오늘')) return base
  const explicit = text.match(/(\d{1,2})월\s*(\d{1,2})일/)
  if (explicit) {
    const date = `${base.slice(0, 4)}-${explicit[1]!.padStart(2, '0')}-${explicit[2]!.padStart(2, '0')}`
    const instant = Date.parse(`${date}T00:00:00Z`)
    return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === date ? date : null
  }
  const day = text.match(/(?:(이번|다음)\s*주\s*)?([일월화수목금토])요일/)
  if (!day) return null
  const target = '일월화수목금토'.indexOf(day[2]!)
  if (day[1]) {
    const monday = addDays(base, -((weekday(base) + 6) % 7))
    return addDays(monday, ((target + 6) % 7) + (day[1] === '다음' ? 7 : 0))
  }
  return addDays(base, (target - weekday(base) + 7) % 7)
}

interface TimeValue { hour: number; minute: number; nextDay: boolean }

function parseTime(match: RegExpMatchArray, inheritedPeriod?: string): TimeValue | null {
  const period = match[1] ?? inheritedPeriod
  let hour = Number(match[2])
  const minute = match[3] === '반' ? 30 : Number(match[3]?.replace('분', '') ?? 0)
  if (hour < 0 || hour > 23 || minute > 59 || (period && hour > 12)) return null
  const nextDay = (period === '밤' || period === '저녁') && hour === 12
  if (period === '오전' || period === '아침') hour %= 12
  else if (period === '오후' || period === '저녁' || period === '밤') hour = nextDay ? 0 : hour % 12 + 12
  else if (hour >= 1 && hour <= 7) hour += 12
  return { hour, minute, nextDay }
}

export function parseDateTime(
  text: string,
  clock: Clock,
  rangeCorrection: RangeCorrection = correctDateRange,
  fallbackDate?: string,
): ParsedDateTime {
  const date = parseDate(text, clock) ?? fallbackDate ?? null
  const allDay = text.includes('종일')
  const result: ParsedDateTime = { date, time: null, allDay }
  if (allDay) {
    if (date) {
      result.start = atTime(date, 0)
      result.end = atTime(date, 23, 59)
    }
    return result
  }
  const matches = [...text.matchAll(TIME_PATTERN)]
  if (!matches[0]) return result
  const first = parseTime(matches[0])
  if (!first) return result
  result.time = `${String(first.hour).padStart(2, '0')}:${String(first.minute).padStart(2, '0')}`
  if (!date) return result
  result.start = atTime(addDays(date, first.nextDay ? 1 : 0), first.hour, first.minute)
  if (matches[1] && /부터[\s\S]*까지/.test(text)) {
    // 밤 11시 뒤의 12시는 다음 날 자정으로 처리한다.
    const last = parseTime(matches[1], matches[0][1])
    if (last) {
      const rawEnd = atTime(date, last.hour, last.minute)
      result.end = rangeCorrection(result.start, rawEnd)
    }
  }
  return result
}

export function formatDateTime(start: string, allDay = false): string {
  const date = start.slice(0, 10)
  const month = Number(date.slice(5, 7))
  const day = Number(date.slice(8, 10))
  const hour = Number(start.slice(11, 13))
  const label = `${month}월 ${day}일(${'일월화수목금토'[weekday(date)]})`
  return allDay ? `${label} 종일` : `${label} ${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${start.slice(14, 16)}`
}
