import { dateInSeoul } from './clock'

export interface CalendarEvent {
  id: string
  title: string
  start: string
  end: string
  allDay: boolean
  timezone: 'Asia/Seoul'
}
export type EventInput = Pick<CalendarEvent, 'title' | 'start' | 'end'> & Partial<Pick<CalendarEvent, 'allDay' | 'timezone'>>
export type WriteName = 'calendar.create' | 'calendar.update' | 'calendar.delete'
export type ToolName = WriteName | 'calendar.list'
export type WriteArgs = EventInput | (EventInput & { id: string }) | { id: string }
export interface Faults { network?: boolean; permissionDenied?: boolean; delayMs?: number }
export type FailureCode = 'INVALID_ARGS' | 'NETWORK' | 'PERMISSION_DENIED' | 'NOT_FOUND'
export type ToolResult =
  | { ok: true; event?: CalendarEvent; events?: CalendarEvent[]; replayed?: boolean }
  | { ok: false; code: FailureCode }

// 가짜 타이머로 제어할 수 있도록 호출 시점의 setTimeout을 사용한다.
export interface Timer {
  setTimeout(callback: () => void, ms: number): ReturnType<typeof setTimeout>
  clearTimeout(handle: ReturnType<typeof setTimeout>): void
}
export const defaultTimer: Timer = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: handle => clearTimeout(handle),
}

export interface Calendar {
  create(args: EventInput, idempotencyKey: string, faults?: Faults): Promise<ToolResult>
  update(args: EventInput & { id: string }, idempotencyKey: string, faults?: Faults): Promise<ToolResult>
  delete(args: { id: string }, idempotencyKey: string, faults?: Faults): Promise<ToolResult>
  list(args?: { date?: string }, faults?: Faults): Promise<ToolResult>
  snapshot(): CalendarEvent[]
}

export function isValidEvent(input: EventInput): boolean {
  return !!input && typeof input === 'object' && typeof input.title === 'string' && !!input.title.trim()
    && Number.isFinite(Date.parse(input.start)) && Number.isFinite(Date.parse(input.end))
    && Date.parse(input.end) >= Date.parse(input.start)
    && (input.timezone === undefined || input.timezone === 'Asia/Seoul')
    && (input.allDay === undefined || typeof input.allDay === 'boolean')
}

export function createCalendar(initial: CalendarEvent[] = [], timer: Timer = defaultTimer): Calendar {
  const events = new Map(initial.map(event => [event.id, { ...event }]))
  const requests = new Map<string, Promise<ToolResult>>()
  let sequence = 0
  const snapshot = () => [...events.values()].map(event => ({ ...event }))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id))

  const run = async (operation: () => ToolResult, faults: Faults): Promise<ToolResult> => {
    if (faults.delayMs && faults.delayMs > 0) {
      await new Promise<void>(resolve => timer.setTimeout(resolve, faults.delayMs!))
    }
    if (faults.network) return { ok: false, code: 'NETWORK' }
    if (faults.permissionDenied) return { ok: false, code: 'PERMISSION_DENIED' }
    return operation()
  }
  const write = async (name: WriteName, args: WriteArgs, key: string, faults: Faults): Promise<ToolResult> => {
    if (!key || !args || typeof args !== 'object' || (name !== 'calendar.delete' && !isValidEvent(args as EventInput))
      || (name !== 'calendar.create' && (!('id' in args) || !args.id))) {
      return { ok: false, code: 'INVALID_ARGS' }
    }
    const cacheKey = `${name}:${key}`
    const existing = requests.get(cacheKey)
    if (existing) {
      const result = await existing
      return result.ok ? { ...result, replayed: true } : result
    }
    const operation = run(() => {
      if (name === 'calendar.create') {
        let id: string
        do { id = `event-${++sequence}` } while (events.has(id))
        const input = args as EventInput
        const event: CalendarEvent = { ...input, title: input.title.trim(), id, allDay: input.allDay ?? false, timezone: 'Asia/Seoul' }
        events.set(id, event)
        return { ok: true, event: { ...event } }
      }
      const id = (args as { id: string }).id
      const before = events.get(id)
      if (!before) return { ok: false, code: 'NOT_FOUND' }
      if (name === 'calendar.delete') {
        events.delete(id)
        return { ok: true, event: { ...before } }
      }
      const input = args as EventInput
      const event: CalendarEvent = { ...input, id, title: input.title.trim(), allDay: input.allDay ?? before.allDay, timezone: 'Asia/Seoul' }
      events.set(id, event)
      return { ok: true, event: { ...event } }
    }, faults)
    // 중복 등록을 막도록 지연 중에도 키를 예약하고 실패하면 해제한다.
    requests.set(cacheKey, operation)
    const result = await operation
    if (!result.ok) requests.delete(cacheKey)
    return result
  }
  return {
    create: (args, key, faults = {}) => write('calendar.create', args, key, faults),
    update: (args, key, faults = {}) => write('calendar.update', args, key, faults),
    delete: (args, key, faults = {}) => write('calendar.delete', args, key, faults),
    list: (args = {}, faults = {}) => run(() => ({
      ok: true, events: snapshot().filter(event => !args.date
        || (dateInSeoul(event.start) <= args.date && dateInSeoul(event.end) >= args.date)),
    }), faults),
    snapshot,
  }
}
