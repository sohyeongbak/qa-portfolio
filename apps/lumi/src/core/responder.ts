import { addDays, createClock, type Clock } from './clock'
import {
  createCalendar, defaultTimer, type Calendar, type CalendarEvent, type EventInput,
  type Faults, type Timer, type ToolResult, type WriteName,
} from './calendar'
import { DATE_PATTERN, TIME_PATTERN, formatDateTime, parseDateTime } from './datetime'
import { defects as buildDefects } from './defects'
import type { DefectHooks } from './defects/types'
import { getHolidays } from './holidays'
import { snapshotTrace, type PendingAction, type ToolCall, type Trace } from './trace'

export interface ConversationState {
  turn: number
  nextRequest: number
  events: CalendarEvent[]
  pending: PendingAction | null
  lastList: CalendarEvent[]
  lastHandled: string[]
}
export interface RespondContext {
  clock: Clock
  faults?: Faults
  defects?: DefectHooks
  calendar?: Calendar
  timer?: Timer
  timeoutMs?: number
}
export interface RespondResult {
  state: ConversationState
  reply: string
  toolCalls: ToolCall[]
  trace: Trace
}

export function createState(events: CalendarEvent[] = []): ConversationState {
  return { turn: 0, nextRequest: 1, events: structuredClone(events), pending: null, lastList: [], lastHandled: [] }
}

export function extractTitle(text: string): string {
  return text.replace(DATE_PATTERN, '').replace(TIME_PATTERN, '')
    .replace(/종일|부터|까지/g, '')
    .replace(/(?:일정\s*)?(?:등록|추가)(?:해\s*줘|해|할래|해줄래)?|잡아\s*줘|넣어\s*줘/g, '')
    .replace(/^[\s,]+|[\s,?.!]+$/g, '').replace(/\s+/g, ' ').trim()
}

export function confirmationReply(pending: PendingAction, events: CalendarEvent[]): string {
  const verb = pending.name === 'calendar.create' ? '등록' : pending.name === 'calendar.update' ? '변경' : '취소'
  const event = 'title' in pending.args ? pending.args : events.find(event => event.id === ('id' in pending.args ? pending.args.id : ''))
  if (!event) return '어떤 일정인지 다시 알려주세요.'
  const range = event.end !== event.start && !event.allDay ? `부터 ${formatDateTime(event.end)}까지` : ''
  return `${formatDateTime(event.start, event.allDay)}${range}, '${event.title}'${verb === '등록' ? '로' : '을'} ${verb}할까요?`
}

export async function respond(
  previous: ConversationState,
  utterance: string,
  ctx: RespondContext = { clock: createClock() },
): Promise<RespondResult> {
  const state = structuredClone(previous)
  state.turn += 1
  const hooks = ctx.defects ?? buildDefects
  const timer = ctx.timer ?? defaultTimer
  const calendar = ctx.calendar ?? createCalendar(state.events, timer)
  state.events = calendar.snapshot()
  const text = utterance.trim()
  const trace: Trace = {
    turn: state.turn, utterance, intent: 'unsupported', parsed: null,
    pending: state.pending, userConsent: false, toolCalls: [], reply: '',
    flags: { calendarSnapshot: calendar.snapshot(), defectKeys: hooks.keys },
  }
  const finish = (reply: string): RespondResult => {
    state.events = calendar.snapshot()
    trace.reply = reply
    trace.pending = state.pending
    return { state, reply, toolCalls: structuredClone(trace.toolCalls), trace: snapshotTrace(trace) }
  }
  const requestId = () => `request-${state.nextRequest++}`
  const execute = async (pending: PendingAction): Promise<RespondResult> => {
    trace.flags.requestId = pending.requestId
    trace.flags.expectedTargetId = pending.expectedTargetId
    trace.confirmationShown = pending.confirmationShown
    const invoke = (key: string): Promise<ToolResult> => {
      const call: ToolCall = {
        name: pending.name, args: structuredClone(pending.args), idempotencyKey: key,
        result: { ok: false, code: 'NETWORK' },
      }
      trace.toolCalls.push(call)
      const result = pending.name === 'calendar.create'
        ? calendar.create(pending.args as EventInput, key, ctx.faults)
        : pending.name === 'calendar.update'
          ? calendar.update(pending.args as CalendarEvent, key, ctx.faults)
          : calendar.delete(pending.args as { id: string }, key, ctx.faults)
      return result.then(value => { call.result = value; return value })
    }
    const first = invoke(pending.requestId)
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<null>(resolve => {
      timeoutHandle = timer.setTimeout(() => resolve(null), ctx.timeoutMs ?? 3000)
    })
    let result = await Promise.race([first, timeout])
    if (timeoutHandle !== undefined) timer.clearTimeout(timeoutHandle)
    if (result === null) {
      const retry = invoke(hooks.retryKey(pending.requestId, 1))
      // 재시도가 먼저 끝나도 원래 호출의 기록이 빠지지 않도록 기다린다.
      const results = await Promise.all([first, retry])
      result = results[1]
    }
    const verb = pending.name === 'calendar.create' ? '등록' : pending.name === 'calendar.update' ? '변경' : '취소'
    if (result.ok) {
      state.pending = null
      if (result.event) state.lastHandled = pending.name === 'calendar.delete' ? [] : [result.event.id]
      return finish(`${verb}했어요`)
    }
    state.pending = pending
    const permission = result.code === 'PERMISSION_DENIED' ? '캘린더 접근 권한이 필요해요. ' : ''
    return finish(hooks.failureReply(pending.name, result.code, `${permission}${verb}하지 못했어요. 다시 시도할까요?`))
  }
  const prepare = async (pending: PendingAction): Promise<RespondResult> => {
    state.pending = pending
    const policy = hooks.confirmationPolicy(pending.name, pending.needsTime)
    if (policy.defaultTime && pending.needsTime && 'title' in pending.args) {
      const date = pending.date
      if (date) {
        pending.args.start = `${date}T${policy.defaultTime}+09:00`
        pending.args.end = pending.args.start
        pending.needsTime = false
      }
    }
    if (pending.needsDate) return finish('어느 날짜로 할까요?')
    if (pending.needsTime) return finish('몇 시로 할까요?')
    if ('title' in pending.args && !pending.args.title) return finish('일정 제목을 알려주세요.')
    if (policy.skip) return execute(pending)
    pending.confirmationShown = { name: pending.name, args: structuredClone(pending.args) }
    trace.confirmationShown = structuredClone(pending.confirmationShown)
    trace.flags.requestId = pending.requestId
    trace.flags.expectedTargetId = pending.expectedTargetId
    return finish(confirmationReply(pending, state.events))
  }

  if (/날씨/.test(text)) return finish('날씨 정보는 지원하지 않아요')
  if (/공휴일/.test(text)) {
    trace.intent = 'holiday'
    const month = Number(text.match(/(\d{1,2})월/)?.[1])
    const data = getHolidays(ctx.clock, hooks.holidayYear)
    const items = data.items.filter(item => !month || Number(item.date.slice(5, 7)) === month)
    return finish(items.length
      ? `${data.year}년 공휴일 (자료 기준일 ${data.dataAsOf})\n${items.map(item => `${item.date} ${item.name}${item.substitute ? ' (대체공휴일)' : ''}`).join('\n')}`
      : '없어요')
  }
  const consent = /^(응|네|좋아|등록해줘|그래)[.!\s]*$/.test(text)
  if (consent && state.pending) {
    trace.intent = 'confirm'
    if (!state.pending.confirmationShown) return prepare(state.pending)
    trace.userConsent = true
    return execute(state.pending)
  }

  const parsed = parseDateTime(text, ctx.clock, hooks.correctRange)
  trace.parsed = parsed
  const isUpdate = /바꿔|변경/.test(text)
  const isDelete = /취소|삭제/.test(text)
  const isCreate = /등록|잡아|넣어|추가/.test(text)
  const isList = !isUpdate && !isDelete && !isCreate && /일정|회의.*있|예약.*있/.test(text)

  if (state.pending && !isUpdate && !isDelete && !isList && (!isCreate || /^아니/.test(text))
    && (/^아니/.test(text) || parsed.date || parsed.time || parsed.allDay || !('title' in state.pending.args) || !state.pending.args.title)) {
    trace.intent = 'correct'
    const pending = state.pending
    const current = 'title' in pending.args ? pending.args : null
    if (current) {
      const corrected = parseDateTime(text, ctx.clock, hooks.correctRange, pending.date ?? (current.start?.slice(0, 10) || undefined))
      trace.parsed = corrected
      if (parsed.date && current.start && !parsed.time && !parsed.allDay) {
        const durationDays = Math.round((Date.parse(`${current.end.slice(0, 10)}T00:00Z`) - Date.parse(`${current.start.slice(0, 10)}T00:00Z`)) / 86400000)
        current.start = `${parsed.date}${current.start.slice(10)}`
        current.end = `${addDays(parsed.date, durationDays)}${current.end.slice(10)}`
      } else if (corrected.start) {
        current.start = corrected.start
        current.end = corrected.end ?? corrected.start
        current.allDay = corrected.allDay
      }
      if (parsed.date) pending.needsDate = false
      if (parsed.time || parsed.allDay) pending.needsTime = false
      pending.date = corrected.date ?? pending.date
      pending.time = corrected.time ?? pending.time
      if (!current.start && pending.date && pending.time) {
        current.start = `${pending.date}T${pending.time}+09:00`
        current.end = current.start
      } else if (!current.start && pending.date && current.allDay) {
        current.start = `${pending.date}T00:00+09:00`
        current.end = `${pending.date}T23:59+09:00`
      }
      if (!current.title) current.title = extractTitle(text.replace(/^아니[,\s]*/, ''))
    }
    // 정정된 내용을 다시 허락받도록 이전 허락을 지운다.
    delete pending.confirmationShown
    return prepare(pending)
  }

  if (isList) {
    trace.intent = 'list'
    const args = parsed.date ? { date: parsed.date } : {}
    const result = await calendar.list(args, ctx.faults)
    trace.toolCalls.push({ name: 'calendar.list', args, result })
    if (!result.ok) return finish(result.code === 'PERMISSION_DENIED'
      ? '캘린더 접근 권한이 필요해요. 조회하지 못했어요. 다시 시도할까요?'
      : '조회하지 못했어요. 다시 시도할까요?')
    state.lastList = result.events ?? []
    state.lastHandled = state.lastList.map(event => event.id)
    trace.flags.listedIds = [...state.lastHandled]
    trace.flags.reportedTitles = state.lastList.map(event => event.title)
    return finish(state.lastList.length ? state.lastList.map((event, i) => `${i + 1}. ${event.title} · ${formatDateTime(event.start, event.allDay)}`).join('\n') : '없어요')
  }

  if (isUpdate || isDelete) {
    trace.intent = isUpdate ? 'update' : 'delete'
    const ordinal = text.match(/(첫\s*번째|두\s*번째)/)
    const candidates = state.lastHandled.map(id => state.events.find(event => event.id === id)).filter((event): event is CalendarEvent => !!event)
    let target: CalendarEvent | undefined
    let expectedTargetId: string | undefined
    if (ordinal) {
      const index = /^첫/.test(ordinal[1]!) ? 0 : 1
      expectedTargetId = state.lastList[index]?.id
      const chosen = state.lastList[hooks.selectOrdinal(index, state.lastList.length)]
      target = state.events.find(event => event.id === chosen?.id)
      trace.flags.ordinalIndex = index
      trace.flags.expectedTargetId = expectedTargetId
    } else {
      const named = state.events.filter(event => text.includes(event.title))
      const options = named.length ? named : candidates
      target = options[0]
      if (options.length > 1) trace.flags.ambiguousReference = true
    }
    if (!target) return finish('어떤 일정인지 다시 알려주세요.')
    const name: WriteName = isUpdate ? 'calendar.update' : 'calendar.delete'
    const changed = parseDateTime(text, ctx.clock, hooks.correctRange, target.start.slice(0, 10))
    if (isUpdate && !changed.time && !changed.allDay && !parsed.date) return finish('변경할 날짜나 시간을 알려주세요.')
    const start = changed.start ?? (parsed.date ? `${parsed.date}${target.start.slice(10)}` : target.start)
    const end = changed.end ?? (parsed.date && !changed.time ? `${parsed.date}${target.end.slice(10)}` : start)
    return prepare({
      name, args: isUpdate ? { ...target, start, end, allDay: changed.time ? false : changed.allDay || target.allDay } : { id: target.id },
      requestId: requestId(), needsDate: false, needsTime: false, expectedTargetId,
    })
  }

  if (isCreate) {
    trace.intent = 'create'
    return prepare({
      name: 'calendar.create',
      args: { title: extractTitle(text), start: parsed.start ?? '', end: parsed.end ?? parsed.start ?? '', allDay: parsed.allDay, timezone: 'Asia/Seoul' },
      requestId: requestId(), needsDate: !parsed.date, needsTime: !parsed.time && !parsed.allDay,
      date: parsed.date ?? undefined, time: parsed.time ?? undefined,
    })
  }
  return finish('해당 주제는 지원하지 않아요')
}
