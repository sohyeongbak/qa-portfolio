import { describe, expect, it } from 'vitest'
import { isRunSummary, resolveReportUrl } from '../../apps/qa-hub/src/data/runs'

const base = {
  generatedAt: '2027-01-18T01:00:00.000Z',
  commit: 'abcdef1',
  runUrl: 'https://github.com/o/r/actions/runs/1',
  stable: { passed: 1, failed: 0, total: 1, reportUrl: 'reports/stable/' },
  rc: { expected: ['LUMI-209'], caught: ['LUMI-209'], missed: [], unexpectedFailures: [], reportUrl: 'reports/rc/' },
}

describe('qa-hub 실행 결과 스키마', () => {
  it('정상 결과를 받아들인다', () => expect(isRunSummary(base)).toBe(true))
  it('로컬 실행(runUrl null)과 rc 미실행(rc null)도 받아들인다', () => {
    expect(isRunSummary({ ...base, runUrl: null })).toBe(true)
    expect(isRunSummary({ ...base, rc: null })).toBe(true)
  })
  it('형식이 틀리면 거부한다', () => {
    expect(isRunSummary({ ...base, rc: { ...base.rc, missed: 'LUMI-1' } })).toBe(false)
    expect(isRunSummary({ ...base, runUrl: 3 })).toBe(false)
    expect(isRunSummary({ ...base, stable: null })).toBe(false)
  })
  it('빈 값·null 링크는 만들지 않는다', () => {
    expect(resolveReportUrl(null, 'https://x.test/')).toBeUndefined()
    expect(resolveReportUrl('', 'https://x.test/')).toBeUndefined()
    expect(resolveReportUrl('javascript:alert(1)', 'https://x.test/')).toBeUndefined()
  })
})
