import type { Check, CheckResult } from './seed'

export const resultLabels: Record<CheckResult, string> = {
  pass: '통과', fail: '실패', carryover: '이월', in_progress: '진행 중',
}

export function countResults(checks: Pick<Check, 'result'>[]): Record<CheckResult, number> {
  return checks.reduce((counts, check) => {
    counts[check.result] += 1
    return counts
  }, { pass: 0, fail: 0, carryover: 0, in_progress: 0 })
}
