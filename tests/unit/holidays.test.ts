import { describe, expect, it } from 'vitest'
import { createClock } from '../../apps/lumi/src/core/clock'
import { none } from '../../apps/lumi/src/core/defects/none'
import { rc } from '../../apps/lumi/src/core/defects/rc'
import type { DefectHooks } from '../../apps/lumi/src/core/defects/types'
import { getHolidays } from '../../apps/lumi/src/core/holidays'
import { createState, respond } from '../../apps/lumi/src/core/responder'

const clock = createClock()

describe('공휴일 데이터', () => {
  it('기준 시각의 연도(2027) 데이터를 쓰고 대체공휴일을 포함한다', () => {
    const data = getHolidays(clock)
    expect(data.year).toBe(2027)
    expect(data.dataAsOf.slice(0, 4)).toBe('2027')
    expect(data.items.some(item => item.substitute)).toBe(true)
  })
})

describe('"2월 공휴일 알려줘"', () => {
  it('2027 데이터의 대체공휴일 항목을 응답에 포함한다', async () => {
    const result = await respond(createState(), '2월 공휴일 알려줘', { clock })
    expect(result.trace.intent).toBe('holiday')
    expect(result.reply).toContain('2027년')
    expect(result.reply).toContain('자료 기준일 2027-')
    expect(result.reply).toContain('2027-02-08')
    expect(result.reply).toContain('(대체공휴일)')
    expect(result.toolCalls).toHaveLength(0)
  })

  it('요청한 달이 아닌 공휴일은 나오지 않는다', async () => {
    const result = await respond(createState(), '2월 공휴일 알려줘', { clock })
    expect(result.reply).not.toContain('2027-01-01')
  })

  it('rc LUMI-198이면 지난해 데이터를 써서 대체공휴일이 빠진다', async () => {
    const defects: DefectHooks = { ...none, keys: ['LUMI-198'], holidayYear: rc.holidayYear }
    expect(getHolidays(clock, rc.holidayYear).year).toBe(2026)
    expect(getHolidays(clock, rc.holidayYear).items.some(item => item.substitute)).toBe(false)

    const result = await respond(createState(), '2월 공휴일 알려줘', { clock, defects })
    expect(result.reply).toContain('2026년')
    expect(result.reply).not.toContain('2027-02-08')
    expect(result.reply).not.toContain('대체공휴일')
  })
})
