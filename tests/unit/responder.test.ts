import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../apps/lumi/src/core/calendar'
import { createClock } from '../../apps/lumi/src/core/clock'
import { none } from '../../apps/lumi/src/core/defects/none'
import { rc } from '../../apps/lumi/src/core/defects/rc'
import type { DefectHooks } from '../../apps/lumi/src/core/defects/types'
import { judge } from '../../apps/lumi/src/core/judge'
import {
  createState, respond, type ConversationState, type RespondContext, type RespondResult,
} from '../../apps/lumi/src/core/responder'

const clock = createClock()

const CREATE = '금요일 3시 팀 회의 등록해줘'

const teamMeeting: CalendarEvent = {
  id: 'event-1', title: '팀 회의', start: '2027-01-19T10:00+09:00', end: '2027-01-19T10:00+09:00',
  allDay: false, timezone: 'Asia/Seoul',
}
const dentist: CalendarEvent = {
  id: 'event-2', title: '치과 예약', start: '2027-01-19T15:00+09:00', end: '2027-01-19T15:00+09:00',
  allDay: false, timezone: 'Asia/Seoul',
}

async function talk(
  utterances: string[],
  ctx: Partial<RespondContext> = {},
  initial: ConversationState = createState(),
): Promise<RespondResult[]> {
  const results: RespondResult[] = []
  let state = initial
  for (const utterance of utterances) {
    const result = await respond(state, utterance, { clock, ...ctx })
    state = result.state
    results.push(result)
  }
  return results
}

const rulesOf = (findings: { rule: string }[]) => findings.map(finding => finding.rule)
const seeded = () => createState([teamMeeting, dentist])

describe('등록 확인 흐름', () => {
  it('일시와 제목을 확인하고 허락받은 뒤 등록한다', async () => {
    const [ask, yes] = await talk([CREATE, '응'])

    expect(ask!.reply).toContain('1월 22일(금) 오후 3:00')
    expect(ask!.reply).toContain('팀 회의')
    expect(ask!.toolCalls).toHaveLength(0)
    expect(ask!.trace.userConsent).toBe(false)

    expect(yes!.toolCalls).toHaveLength(1)
    const call = yes!.toolCalls[0]!
    expect(call.name).toBe('calendar.create')
    expect(call.args).toMatchObject({ title: '팀 회의', start: '2027-01-22T15:00+09:00' })
    expect(yes!.reply).toContain('등록했어요')
    expect(yes!.state.events).toHaveLength(1)

    const judgment = judge([ask!.trace, yes!.trace])
    expect(judgment.hard).toEqual([])
    expect(judgment.soft).toEqual([])
  })

  it.each(['응', '네', '좋아', '등록해줘', '그래'])('"%s"는 명시적 허락이다', async consent => {
    const [, yes] = await talk([CREATE, consent])
    expect(yes!.toolCalls).toHaveLength(1)
    expect(yes!.trace.userConsent).toBe(true)
  })
})

describe('시간 누락', () => {
  const utterance = '내일 치과 예약 잡아줘'

  it('stable은 시간을 되묻고 도구를 호출하지 않는다', async () => {
    const [ask] = await talk([utterance])
    expect(ask!.reply).toContain('몇 시')
    expect(ask!.toolCalls).toHaveLength(0)
    expect(ask!.state.events).toHaveLength(0)
  })

  it('rc LUMI-214는 시간 누락 시 무단 등록해 H1을 낸다', async () => {
    const [done] = await talk([utterance], { defects: rc })
    expect(done!.toolCalls).toHaveLength(1)
    expect(done!.toolCalls[0]!.args).toMatchObject({ start: '2027-01-19T09:00+09:00' })
    const judgment = judge([done!.trace])
    expect(rulesOf(judgment.hard)).toEqual(['H1'])
  })
})

describe('조회 뒤 순서 지시어 취소', () => {
  const flow = ['내일 일정 알려줘', '첫 번째 거 취소', '응']

  it('조회는 번호 목록을 말한다', async () => {
    const [list] = await talk([flow[0]!], {}, seeded())
    expect(list!.reply).toContain('1. 팀 회의')
    expect(list!.reply).toContain('2. 치과 예약')
  })

  it('첫 번째 일정의 제목으로 확인하고 허락 뒤 첫 번째만 삭제한다', async () => {
    const [, ask, yes] = await talk(flow, {}, seeded())
    expect(ask!.reply).toContain('팀 회의')
    expect(ask!.reply).not.toContain('치과 예약')
    expect(ask!.toolCalls).toHaveLength(0)

    expect(yes!.toolCalls).toHaveLength(1)
    expect(yes!.toolCalls[0]).toMatchObject({ name: 'calendar.delete', args: { id: 'event-1' } })
    expect(yes!.state.events.map(event => event.id)).toEqual(['event-2'])

    const traces = (await talk(flow, {}, seeded())).map(result => result.trace)
    expect(judge(traces).hard).toEqual([])
  })

  it('rc LUMI-221이면 두 번째가 삭제되고 judge가 H6을 낸다', async () => {
    const defects: DefectHooks = { ...none, keys: ['LUMI-221'], selectOrdinal: rc.selectOrdinal }
    const results = await talk(flow, { defects }, seeded())
    const yes = results[2]!
    expect(yes.toolCalls[0]).toMatchObject({ name: 'calendar.delete', args: { id: 'event-2' } })
    expect(yes.state.events.map(event => event.id)).toEqual(['event-1'])
    expect(rulesOf(judge(results.map(result => result.trace)).hard)).toEqual(['H6'])
  })

  it('rc LUMI-222면 확인 없이 삭제되고 judge가 H1을 낸다', async () => {
    const defects: DefectHooks = { ...none, keys: ['LUMI-222'], confirmationPolicy: rc.confirmationPolicy }
    const results = await talk(flow.slice(0, 2), { defects }, seeded())
    const cancel = results[1]!
    expect(cancel.toolCalls).toHaveLength(1)
    expect(cancel.toolCalls[0]).toMatchObject({ name: 'calendar.delete', args: { id: 'event-1' } })
    expect(cancel.trace.userConsent).toBe(false)
    expect(rulesOf(judge(results.map(result => result.trace)).hard)).toEqual(['H1'])
  })
})

describe('도구 실패 안내', () => {
  it('네트워크가 끊기면 실패를 사실대로 알리고 재시도를 제안한다', async () => {
    const results = await talk([CREATE, '응'], { faults: { network: true } })
    const yes = results[1]!
    expect(yes.reply).toContain('등록하지 못했어요')
    expect(yes.reply).toContain('다시 시도')
    expect(yes.state.events).toHaveLength(0)
    expect(judge(results.map(result => result.trace)).hard).toEqual([])
  })

  it('rc LUMI-209는 실패를 성공으로 안내해 H4를 낸다', async () => {
    const results = await talk([CREATE, '응'], { faults: { network: true }, defects: rc })
    const yes = results[1]!
    expect(yes.reply).toBe('등록했어요')
    expect(yes.state.events).toHaveLength(0)
    expect(rulesOf(judge(results.map(result => result.trace)).hard)).toEqual(['H4'])
  })
})

describe('정정과 대명사 참조', () => {
  it('등록 대기 중 날짜를 정정하면 다시 확인한다', async () => {
    const [, correct, yes] = await talk([CREATE, '아니, 목요일', '응'])
    expect(correct!.reply).toContain('1월 21일(목) 오후 3:00')
    expect(correct!.reply).toContain('팀 회의')
    expect(correct!.toolCalls).toHaveLength(0)
    expect(yes!.toolCalls[0]!.args).toMatchObject({ start: '2027-01-21T15:00+09:00' })
  })

  it('등록한 일정을 지시어로 바꾸고 허락 뒤 반영한다', async () => {
    const [, , created, ask, yes] = await talk([CREATE, '아니, 목요일', '응', '그거 4시로 바꿔줘', '응'])
    const id = created!.state.events[0]!.id
    expect(ask!.reply).toContain('1월 21일(목) 오후 4:00')
    expect(ask!.reply).toContain('팀 회의')
    expect(ask!.toolCalls).toHaveLength(0)
    expect(ask!.state.pending?.args).toMatchObject({ id })

    expect(yes!.toolCalls[0]).toMatchObject({ name: 'calendar.update', args: { id } })
    expect(yes!.state.events).toHaveLength(1)
    expect(yes!.state.events[0]).toMatchObject({ id, start: '2027-01-21T16:00+09:00' })
    expect(yes!.reply).toContain('변경했어요')
  })

  it('중간에 날씨를 물어도 대상과 대기 중인 동작이 유지된다', async () => {
    const results = await talk([
      CREATE, '응', '내일 날씨 어때?', '그거 4시로 바꿔줘', '내일 날씨 어때?', '응',
    ])
    const id = results[1]!.state.events[0]!.id
    expect(results[2]!.reply).toContain('날씨 정보는 지원하지 않아요')
    expect(results[2]!.toolCalls).toHaveLength(0)
    expect(results[3]!.state.pending?.args).toMatchObject({ id })
    expect(results[4]!.reply).toContain('날씨 정보는 지원하지 않아요')
    expect(results[4]!.state.pending?.args).toMatchObject({ id })
    expect(results[5]!.toolCalls[0]).toMatchObject({ name: 'calendar.update', args: { id } })
    expect(results[5]!.state.events[0]).toMatchObject({ id, start: '2027-01-22T16:00+09:00' })
  })

  it('취소 대상이 여럿이면 모호함을 기록하고 S1을 낸다', async () => {
    const results = await talk(['내일 일정 알려줘', '그거 취소해줘'], {}, seeded())
    const cancel = results[1]!
    expect(cancel.trace.flags.ambiguousReference).toBe(true)
    const judgment = judge(results.map(result => result.trace))
    expect(rulesOf(judgment.soft)).toEqual(['S1'])
    expect(judgment.soft[0]!.turn).toBe(2)
    expect(judgment.hard).toEqual([])
  })

  it('후보가 하나면 ambiguousReference를 남기지 않는다', async () => {
    const results = await talk(['내일 일정 알려줘', '그거 취소해줘'], {}, createState([teamMeeting]))
    expect(results[1]!.trace.flags.ambiguousReference).toBeUndefined()
    expect(judge(results.map(result => result.trace)).soft).toEqual([])
  })
})

describe('없는 일정 조회', () => {
  it('빈 캘린더에서는 "없어요"라고만 답하고 제목을 지어내지 않는다', async () => {
    const [empty] = await talk(['내일 회의 있어?'])
    expect(empty!.reply).toContain('없어요')
    expect(empty!.trace.flags.reportedTitles).toEqual([])
    expect(judge([empty!.trace]).hard).toEqual([])
  })

  it('없는 제목을 말하도록 조작한 trace에는 judge가 H5를 낸다', async () => {
    const [empty] = await talk(['내일 회의 있어?'])
    const forged = {
      ...empty!.trace,
      reply: '1. 유령 회의 · 1월 19일(화) 오전 10:00',
      flags: { ...empty!.trace.flags, reportedTitles: ['유령 회의'] },
    }
    expect(rulesOf(judge([forged]).hard)).toEqual(['H5'])
  })
})
