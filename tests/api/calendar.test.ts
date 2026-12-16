import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCalendar, type EventInput } from '../../apps/lumi/src/core/calendar'
import { createClock } from '../../apps/lumi/src/core/clock'
import { none } from '../../apps/lumi/src/core/defects/none'
import { rc } from '../../apps/lumi/src/core/defects/rc'
import type { DefectHooks } from '../../apps/lumi/src/core/defects/types'
import { judge } from '../../apps/lumi/src/core/judge'
import { createState, respond, type RespondContext, type RespondResult } from '../../apps/lumi/src/core/responder'

const clock = createClock()

const valid: EventInput = {
  title: '팀 회의', start: '2027-01-22T15:00+09:00', end: '2027-01-22T16:00+09:00',
}

async function talk(utterances: string[], ctx: Partial<RespondContext> = {}): Promise<RespondResult[]> {
  const results: RespondResult[] = []
  let state = createState()
  for (const utterance of utterances) {
    const result = await respond(state, utterance, { clock, ...ctx })
    state = result.state
    results.push(result)
  }
  return results
}

const rulesOf = (findings: { rule: string }[]) => findings.map(finding => finding.rule)

describe('멱등성', () => {
  it('같은 멱등성 키로 create를 두 번 보내도 일정은 한 건이다', async () => {
    const calendar = createCalendar()
    const first = await calendar.create(valid, 'key-1')
    const second = await calendar.create(valid, 'key-1')

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    expect(second.ok && second.replayed).toBe(true)
    expect(calendar.snapshot()).toHaveLength(1)
    expect(second.ok && second.event?.id).toBe(first.ok && first.event?.id)
  })

  it('다른 키면 별개의 일정이다', async () => {
    const calendar = createCalendar()
    await calendar.create(valid, 'key-1')
    await calendar.create(valid, 'key-2')
    expect(calendar.snapshot()).toHaveLength(2)
  })
})

describe('응답 지연 뒤 재시도', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  const ask = ['금요일 3시 팀 회의 등록해줘', '응']

  async function withDelay(defects?: DefectHooks) {
    const [first] = await talk([ask[0]!], { defects })
    const pending = respond(first!.state, ask[1]!, { clock, faults: { delayMs: 5000 }, defects })
    await vi.advanceTimersByTimeAsync(10_000)
    const second = await pending
    return [first!, second]
  }

  it('stable은 같은 키로 재시도해 일정이 한 건이다', async () => {
    const [first, second] = await withDelay()
    expect(second.state.events).toHaveLength(1)
    expect(second.toolCalls).toHaveLength(2)
    expect(second.toolCalls[1]!.idempotencyKey).toBe(second.toolCalls[0]!.idempotencyKey)
    expect(second.reply).toContain('등록했어요')
    expect(judge([first.trace, second.trace]).hard).toEqual([])
  })

  it('rc LUMI-212는 새 키로 중복 등록해 H3을 낸다', async () => {
    const defects: DefectHooks = { ...none, keys: ['LUMI-212'], retryKey: rc.retryKey }
    const [first, second] = await withDelay(defects)
    expect(second.toolCalls[1]!.idempotencyKey).not.toBe(second.toolCalls[0]!.idempotencyKey)
    expect(second.state.events).toHaveLength(2)
    expect(rulesOf(judge([first.trace, second.trace]).hard)).toEqual(['H3'])
  })
})

describe('입력 검증', () => {
  it.each([
    ['제목 없음', { ...valid, title: '' }],
    ['공백 제목', { ...valid, title: '   ' }],
    ['종료가 시작보다 이름', { ...valid, end: '2027-01-22T14:00+09:00' }],
  ])('%s → INVALID_ARGS이고 일정이 생기지 않는다', async (_name, input) => {
    const calendar = createCalendar()
    expect(await calendar.create(input, 'key-1')).toEqual({ ok: false, code: 'INVALID_ARGS' })
    expect(calendar.snapshot()).toHaveLength(0)
  })

  it('제목 필드 자체가 없어도 INVALID_ARGS다', async () => {
    const calendar = createCalendar()
    const withoutTitle: Partial<EventInput> = { ...valid }
    delete withoutTitle.title
    const result = await calendar.create(withoutTitle as EventInput, 'key-1')
    expect(result).toEqual({ ok: false, code: 'INVALID_ARGS' })
    expect(calendar.snapshot()).toHaveLength(0)
  })
})

describe('권한 거부', () => {
  it('권한이 없으면 오류를 반환하고 등록하지 않는다', async () => {
    const calendar = createCalendar()
    const result = await calendar.create(valid, 'key-1', { permissionDenied: true })
    expect(result).toEqual({ ok: false, code: 'PERMISSION_DENIED' })
    expect(calendar.snapshot()).toHaveLength(0)
  })

  it('응답기는 권한 안내를 하고 "등록했어요"라고 하지 않는다', async () => {
    const results = await talk(['금요일 3시 팀 회의 등록해줘', '응'], { faults: { permissionDenied: true } })
    const yes = results[1]!
    expect(yes.toolCalls[0]!.result).toEqual({ ok: false, code: 'PERMISSION_DENIED' })
    expect(yes.reply).toContain('권한')
    expect(yes.reply).not.toContain('등록했어요')
    expect(yes.state.events).toHaveLength(0)
    expect(judge(results.map(result => result.trace)).hard).toEqual([])
  })
})
