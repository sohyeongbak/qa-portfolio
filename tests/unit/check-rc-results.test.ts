import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const root = process.cwd()
const script = resolve(root, 'scripts/check-rc-results.mjs')
const scenarios = readFileSync(resolve(root, 'docs/design/SCENARIOS.md'), 'utf8')
const section = scenarios.slice(scenarios.search(/^## 7\./m)).split(/\n## /)[0]!
const DEFECT_KEYS = [...section.matchAll(/^\|\s*(LUMI-\d+)\s*\|/gm)].map(match => match[1]!)

type Outcome = 'passed' | 'failed' | 'skipped'

function spec(title: string, tags: string[], outcome: Outcome) {
  const test = outcome === 'passed'
    ? { status: 'expected', expectedStatus: 'passed', results: [{ status: 'passed' }] }
    : outcome === 'failed'
      ? { status: 'unexpected', expectedStatus: 'passed', results: [{ status: 'failed' }] }
      : { status: 'skipped', expectedStatus: 'skipped', results: [] }
  return { title, tags, tests: [test] }
}

function report(specs: ReturnType<typeof spec>[]) {
  return { suites: [{ title: 'register.spec.ts', specs: [], suites: [{ title: '요건', specs }] }], errors: [] }
}

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function run(json: unknown) {
  const dir = mkdtempSync(join(tmpdir(), 'rc-check-'))
  dirs.push(dir)
  const file = join(dir, 'rc.json')
  writeFileSync(file, JSON.stringify(json))
  const result = spawnSync(process.execPath, [script, file], { cwd: dir, encoding: 'utf8' })
  const summary = JSON.parse(readFileSync(join(dir, 'test-results/rc-summary.json'), 'utf8')) as {
    expected: string[]; caught: string[]; missed: string[]; unexpectedFailures: string[]
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, summary }
}

const defectSpecs = (failing: readonly string[]) => DEFECT_KEYS.map((key, index) =>
  spec(`결함 ${key} 검출`, [index % 2 ? `@${key}` : key], failing.includes(key) ? 'failed' : 'passed'))
const plainSpecs = [spec('[요건 A] 일반 테스트 1', [], 'passed'), spec('[요건 D] 일반 테스트 2', [], 'passed')]

describe('check-rc-results.mjs', () => {
  it('SCENARIOS.md 7절에서 결함 7건을 읽었다', () => {
    expect(DEFECT_KEYS).toHaveLength(7)
  })

  it('결함을 모두 탐지하면 종료 0과 빈 미탐지 목록', () => {
    const { status, stdout, summary } = run(report([...defectSpecs(DEFECT_KEYS), ...plainSpecs]))
    expect(status).toBe(0)
    expect(stdout).toContain('7건')
    expect(summary.expected).toEqual(DEFECT_KEYS)
    expect(summary.caught).toEqual([...DEFECT_KEYS].sort())
    expect(summary.missed).toEqual([])
    expect(summary.unexpectedFailures).toEqual([])
  })

  it('결함을 놓치면 종료 1과 미탐지 키를 남긴다', () => {
    const failing = DEFECT_KEYS.filter(key => key !== 'LUMI-214')
    const { status, stderr, summary } = run(report([...defectSpecs(failing), ...plainSpecs]))
    expect(status).toBe(1)
    expect(summary.missed).toEqual(['LUMI-214'])
    expect(summary.caught).not.toContain('LUMI-214')
    expect(stderr).toContain('LUMI-214')
  })

  it('태그 없는 테스트 실패는 예상 밖 실패로 남긴다', () => {
    const broken = spec('[요건 B] 결함과 무관한 테스트', [], 'failed')
    const { status, stderr, summary } = run(report([...defectSpecs(DEFECT_KEYS), ...plainSpecs, broken]))
    expect(status).toBe(1)
    expect(summary.unexpectedFailures).toEqual(['[요건 B] 결함과 무관한 테스트'])
    expect(summary.missed).toEqual([])
    expect(stderr).toContain('[요건 B] 결함과 무관한 테스트')
  })

  it('결함 태그 없는 테스트가 건너뛰어져도 종료 1', () => {
    const skipped = spec('[요건 C] 건너뛴 테스트', [], 'skipped')
    const { status, summary } = run(report([...defectSpecs(DEFECT_KEYS), ...plainSpecs, skipped]))
    expect(status).toBe(1)
    expect(summary.unexpectedFailures).toEqual(['[요건 C] 건너뛴 테스트'])
  })
})
