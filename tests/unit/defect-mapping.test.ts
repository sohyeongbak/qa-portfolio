import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RC_DEFECT_KEYS, rc } from '../../apps/lumi/src/core/defects/rc'
import { none } from '../../apps/lumi/src/core/defects/none'

const EXPECTED = ['LUMI-209', 'LUMI-212', 'LUMI-214', 'LUMI-217', 'LUMI-221', 'LUMI-222', 'LUMI-198']

function scenarioKeys(): string[] {
  const text = readFileSync(resolve(process.cwd(), 'docs/design/SCENARIOS.md'), 'utf8')
  const start = text.search(/^## 7\./m)
  expect(start, 'SCENARIOS.md에 7절이 있어야 해요').toBeGreaterThanOrEqual(0)
  const section = text.slice(start)
  return [...section.matchAll(/^\|\s*(LUMI-\d+)\s*\|/gm)].map(match => match[1]!)
}

describe('rc 결함 키 ↔ SCENARIOS.md 7절', () => {
  it('RC_DEFECT_KEYS 집합이 7절 표의 키 집합과 같다', () => {
    const fromDoc = scenarioKeys()
    expect(new Set(fromDoc).size).toBe(fromDoc.length)
    expect(new Set(RC_DEFECT_KEYS)).toEqual(new Set(fromDoc))
  })

  it('두 집합 모두 약속한 7개 키다', () => {
    expect(new Set(scenarioKeys())).toEqual(new Set(EXPECTED))
    expect(new Set(RC_DEFECT_KEYS)).toEqual(new Set(EXPECTED))
    expect(RC_DEFECT_KEYS).toHaveLength(7)
  })

  it('rc 훅이 노출하는 키와 같고, 기대 동작 훅에는 결함 키가 없다', () => {
    expect([...rc.keys].sort()).toEqual([...EXPECTED].sort())
    expect(none.keys).toEqual([])
  })
})
