import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { seed, toFirestoreDocs } from '../../apps/qa-hub/src/data/seed'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const root = process.cwd()
const scenarios = readFileSync(resolve(root, 'docs/design/SCENARIOS.md'), 'utf8')
const rules = readFileSync(resolve(root, 'firestore.rules'), 'utf8')

const section1 = scenarios.slice(scenarios.search(/^## 1\./m)).split(/\n## /)[0]!
const section7 = scenarios.slice(scenarios.search(/^## 7\./m)).split(/\n## /)[0]!
const SCENARIO_DEFECT_KEYS = [...section7.matchAll(/^\|\s*(LUMI-\d+)\s*\|/gm)].map(match => match[1]!)
const SCENARIO_FAIL_LINES = section1.split('\n').filter(line => /— Fail →/.test(line))
const READABLE_COLLECTIONS = [...rules.matchAll(/match \/(\w+)\/\{id\}\s*\{[^}]*allow read: if request\.auth != null;/g)]
  .map(match => match[1]!)

describe('qa-hub 시드(seed.json)', () => {
  it('시드의 요건·결함·TC와 검토 이력이 명세와 맞는다', () => {
    expect(Object.keys(seed.requirements).sort()).toEqual(['A', 'B', 'C', 'D', 'E'])

    const failChecks = Object.values(seed.checks).filter(check => check.result === 'fail')
    const failKeys = new Set(failChecks.map(check => check.defectKey))
    expect(failKeys.has(undefined), 'fail 체크항목은 모두 결함 키가 있다').toBe(false)
    expect(SCENARIO_DEFECT_KEYS.length).toBe(7)
    for (const key of failKeys) expect(SCENARIO_DEFECT_KEYS, `${key}`).toContain(key)

    expect(SCENARIO_FAIL_LINES.length).toBeGreaterThan(0)
    expect(failChecks.length).toBe(SCENARIO_FAIL_LINES.length)

    expect(Object.keys(seed.testCases)).toEqual(expect.arrayContaining(['TC-01', 'TC-02', 'TC-03']))

    const drafts = [...seed.defects['LUMI-209']!.drafts].sort((a, b) => a.version - b.version)
    expect(drafts.map(draft => draft.review.verdict)).toEqual(['rejected', 'approved'])
  })

  it('시드 경로는 허용된 컬렉션에 속하고 ID가 겹치지 않는다', () => {
    expect([...READABLE_COLLECTIONS].sort()).toEqual(
      ['checks', 'defects', 'requirements', 'riskAreas', 'specs', 'sprints', 'testCases'])

    const docs = toFirestoreDocs()
    expect(docs.length).toBeGreaterThan(0)
    const paths = docs.map(doc => doc.path)
    expect(new Set(paths).size, '경로 중복').toBe(paths.length)
    for (const path of paths) {
      const [collection, id, ...rest] = path.split('/')
      expect(rest, `${path}는 컬렉션/문서ID 두 단계`).toEqual([])
      expect(id, `${path}의 문서 ID`).toBeTruthy()
      expect(READABLE_COLLECTIONS, `${path}의 컬렉션`).toContain(collection)
    }
    for (const collection of READABLE_COLLECTIONS) {
      const ids = paths.filter(path => path.startsWith(`${collection}/`)).map(path => path.split('/')[1])
      expect(new Set(ids).size, `${collection} ID 중복`).toBe(ids.length)
    }
  })
})
