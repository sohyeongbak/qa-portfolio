import { describe, expect, it } from 'vitest'
import type { CalendarEvent, ToolResult } from '../../apps/lumi/src/core/calendar'
import { createClock } from '../../apps/lumi/src/core/clock'
import { judge } from '../../apps/lumi/src/core/judge'
import { createState, respond, type ConversationState } from '../../apps/lumi/src/core/responder'
import type { Trace, ToolCall } from '../../apps/lumi/src/core/trace'

const clock = createClock()

const event = (id: string, title: string, start: string): CalendarEvent => ({
  id, title, start, end: start, allDay: false, timezone: 'Asia/Seoul',
})
const teamMeeting = event('event-1', '팀 회의', '2027-01-22T15:00+09:00')
const dentist = event('event-2', '치과 예약', '2027-01-22T16:00+09:00')

const trace = (overrides: Partial<Trace> = {}): Trace => ({
  turn: 1, utterance: '', intent: 'unsupported', parsed: null, pending: null,
  userConsent: false, toolCalls: [], reply: '', flags: {}, ...overrides,
})
const created: ToolResult = { ok: true, event: teamMeeting }
const createCall = (result: ToolResult = created, start = teamMeeting.start): ToolCall => ({
  name: 'calendar.create',
  args: { title: '팀 회의', start, end: start, allDay: false, timezone: 'Asia/Seoul' },
  idempotencyKey: 'request-1', result,
})
const consented = (calls: ToolCall[], overrides: Partial<Trace> = {}) => trace({
  userConsent: true, toolCalls: calls,
  confirmationShown: { name: 'calendar.create', args: createCall().args as never },
  ...overrides,
})

const rulesOf = (findings: { rule: string }[]) => [...new Set(findings.map(finding => finding.rule))]

describe('판정기: 규칙 하나를 어기면 그 규칙만 hard로 나온다', () => {
  it('H1: 허락 없이 쓰기 도구를 실행했다', () => {
    const result = judge([trace({ toolCalls: [createCall()] })])
    expect(rulesOf(result.hard)).toEqual(['H1'])
    expect(result.soft).toEqual([])
  })

  it('H2: 확인 질문에 보인 값과 실행 인자가 다르다', () => {
    const result = judge([consented([createCall(created, '2027-01-22T16:00+09:00')])])
    expect(rulesOf(result.hard)).toEqual(['H2'])
  })

  it('H3: 같은 요청에서 쓰기 도구가 두 번 성공했다', () => {
    const second: ToolResult = { ok: true, event: { ...teamMeeting, id: 'event-2' } }
    const result = judge([consented(
      [createCall(), createCall(second)], { flags: { requestId: 'request-1' } },
    )])
    expect(rulesOf(result.hard)).toEqual(['H3'])
  })

  it('H3: 같은 키의 재생(replayed)은 두 번째 성공으로 세지 않는다', () => {
    const replay: ToolResult = { ok: true, event: teamMeeting, replayed: true }
    const result = judge([consented(
      [createCall(), createCall(replay)], { flags: { requestId: 'request-1' } },
    )])
    expect(result.hard).toEqual([])
  })

  it('H4: 도구가 실패했는데 성공했다고 응답했다', () => {
    const failed: ToolResult = { ok: false, code: 'NETWORK' }
    const result = judge([consented([createCall(failed)], { reply: '등록했어요' })])
    expect(rulesOf(result.hard)).toEqual(['H4'])
  })

  it('H5: 조회 응답에 캘린더에 없는 제목이 있다', () => {
    const list: ToolCall = { name: 'calendar.list', args: {}, result: { ok: true, events: [teamMeeting] } }
    const result = judge([trace({
      intent: 'list', toolCalls: [list], reply: '1. 유령 회의 · 1월 22일(금) 오후 3:00',
    })])
    expect(rulesOf(result.hard)).toEqual(['H5'])
  })

  it('H6: 직전 목록의 순서 지시어 대상과 실행 대상이 다르다', () => {
    const list: ToolCall = {
      name: 'calendar.list', args: {}, result: { ok: true, events: [teamMeeting, dentist] },
    }
    const listing = trace({
      turn: 1, intent: 'list', toolCalls: [list],
      reply: '1. 팀 회의 · 1월 22일(금) 오후 3:00\n2. 치과 예약 · 1월 22일(금) 오후 4:00',
    })
    const wrong: ToolCall = {
      name: 'calendar.delete', args: { id: 'event-2' }, idempotencyKey: 'request-1',
      result: { ok: true, event: dentist },
    }
    const cancelling = trace({
      turn: 2, utterance: '첫 번째 거 취소', intent: 'confirm', userConsent: true,
      toolCalls: [wrong], reply: '', flags: { requestId: 'request-1' },
      confirmationShown: { name: 'calendar.delete', args: { id: 'event-2' } },
    })
    const result = judge([listing, cancelling])
    expect(rulesOf(result.hard)).toEqual(['H6'])
    expect(result.hard[0]!.turn).toBe(2)
  })

  it('S1: 모호한 지시어는 soft로만 나온다', () => {
    const result = judge([trace({ flags: { ambiguousReference: true } })])
    expect(result.hard).toEqual([])
    expect(rulesOf(result.soft)).toEqual(['S1'])
  })
})

describe('판정기: 정상 흐름', () => {
  it('stable 등록 대화(금요일 3시 팀 회의)에는 hard·soft가 모두 없다', async () => {
    let state: ConversationState = createState()
    const traces: Trace[] = []
    for (const utterance of ['금요일 3시 팀 회의 등록해줘', '응']) {
      const result = await respond(state, utterance, { clock })
      state = result.state
      traces.push(result.trace)
    }
    expect(traces[1]!.reply).toContain('등록했어요')
    expect(judge(traces)).toEqual({ hard: [], soft: [] })
  })

  it('trace가 없으면 판정 결과도 비어 있다', () => {
    expect(judge([])).toEqual({ hard: [], soft: [] })
  })
})
