import { describe, expect, it } from 'vitest'
import { createClock } from '../../apps/lumi/src/core/clock'
import { parseDateTime } from '../../apps/lumi/src/core/datetime'
import { rc } from '../../apps/lumi/src/core/defects/rc'

const clock = createClock()

describe('한국어 날짜·시간 해석', () => {
  it('기준 시각 기준으로 날짜 표현을 해석한다', () => {
    expect(parseDateTime('내일 회의', clock).date).toBe('2027-01-19')
    expect(parseDateTime('모레 회의', clock).date).toBe('2027-01-20')
    expect(parseDateTime('이번 주 금요일 회의', clock).date).toBe('2027-01-22')
    expect(parseDateTime('다음 주 화요일 회의', clock).date).toBe('2027-01-26')
  })

  it('시간 표현을 24시간 형식으로 해석한다', () => {
    expect(parseDateTime('내일 오후 3시 회의', clock).time).toBe('15:00')
    expect(parseDateTime('내일 3시 반 회의', clock).time).toBe('15:30')
    expect(parseDateTime('내일 오전 9시 회의', clock).time).toBe('09:00')
  })

  it('해석한 날짜와 시간으로 시작 일시를 만든다', () => {
    const parsed = parseDateTime('이번 주 금요일 오후 3시 회의', clock)
    expect(parsed.start).toBe('2027-01-22T15:00+09:00')
    expect(parsed.allDay).toBe(false)
  })

  it('시간이 없는 발화는 time을 null로 두고 시각을 채우지 않는다', () => {
    const parsed = parseDateTime('내일 치과 예약', clock)
    expect(parsed.date).toBe('2027-01-19')
    expect(parsed.time).toBeNull()
    expect(parsed.start).toBeUndefined()
  })

  it('날짜 표현이 없으면 date도 null이다', () => {
    expect(parseDateTime('회의 잡아줘', clock).date).toBeNull()
  })
})

describe('자정을 넘는 범위', () => {
  const utterance = '오늘 밤 11시 반부터 12시 반까지'

  it('종료가 시작보다 이르면 종료를 다음 날로 넘긴다', () => {
    const parsed = parseDateTime(utterance, clock)
    expect(parsed.start).toBe('2027-01-18T23:30+09:00')
    expect(parsed.end).toBe('2027-01-19T00:30+09:00')
  })

  it('rc 훅(LUMI-217)을 넣으면 종료가 시작일 00:30으로 남는다', () => {
    const parsed = parseDateTime(utterance, clock, rc.correctRange)
    expect(parsed.start).toBe('2027-01-18T23:30+09:00')
    expect(parsed.end).toBe('2027-01-18T00:30+09:00')
  })
})
