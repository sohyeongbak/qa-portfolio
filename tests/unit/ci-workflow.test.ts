import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Step { uses?: string; run?: string; if?: string; with?: Record<string, unknown> }
interface Workflow {
  on: { pull_request?: unknown; push?: { branches?: string[] } }
  permissions: Record<string, string>
  jobs: Record<string, { steps: Step[] }>
}

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const path = resolve(process.cwd(), '.github/workflows/ci.yml')
const workflow = parse(readFileSync(path, 'utf8')) as Workflow
const runs = Object.values(workflow.jobs).flatMap(job => job.steps.map(step => step.run).filter(Boolean))

describe('CI 워크플로(ci.yml)', () => {
  it('pull_request와 push(main)에서 실행된다', () => {
    expect(workflow.on).toHaveProperty('pull_request')
    expect(workflow.on.push?.branches).toEqual(['main'])
  })

  it('permissions는 contents: read뿐이다', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
  })

  it('설치부터 빌드까지 검사를 순서대로 실행한다', () => {
    const expected = ['npm ci', 'npm run lint', 'npm run typecheck', 'npm test', 'npm run build']
    const indexes = expected.map(command => runs.indexOf(command))
    expect(indexes.every(index => index >= 0), `누락된 단계: ${expected.filter((_, i) => indexes[i] === -1)}`).toBe(true)
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b))
  })

  it('빌드 뒤 Chromium 설치와 stable E2E를 실행한다', () => {
    const install = runs.findIndex(run => /^npx playwright install\b.*\bchromium\b/.test(run ?? ''))
    const e2e = runs.indexOf('npm run e2e:stable')
    expect(install).toBeGreaterThan(runs.indexOf('npm run build'))
    expect(e2e).toBeGreaterThan(install)
  })

  it('실패해도 stable 리포트를 7일간 보관한다', () => {
    const steps = Object.values(workflow.jobs).flatMap(job => job.steps)
    const upload = steps.find(step => step.uses?.startsWith('actions/upload-artifact@'))
    expect(upload?.if).toBe('always()')
    expect(upload?.with).toMatchObject({
      name: 'e2e-report-stable', path: 'playwright-report/stable', 'retention-days': 7,
    })
    expect(steps.indexOf(upload!)).toBeGreaterThan(steps.findIndex(step => step.run === 'npm run e2e:stable'))
  })

  it('Java 설치와 규칙·허브 검사를 시크릿 없이 실행한다', () => {
    const steps = Object.values(workflow.jobs).flatMap(job => job.steps)
    const java = steps.findIndex(step => step.uses?.startsWith('actions/setup-java@'))
    const rules = steps.findIndex(step => step.run === 'npm run test:rules')
    const hub = steps.findIndex(step => step.run === 'npm run e2e:hub')
    expect(java, 'setup-java 단계').toBeGreaterThanOrEqual(0)
    expect(steps[java]?.with).toMatchObject({ distribution: 'temurin', 'java-version': '21' })
    expect(rules, 'test:rules 단계').toBeGreaterThan(java)
    expect(hub, 'e2e:hub 단계').toBeGreaterThan(rules)
    expect(java).toBeGreaterThan(steps.findIndex(step => step.run === 'npm run e2e:stable'))
    expect(readFileSync(path, 'utf8')).not.toMatch(/secrets\./)
    expect(workflow.permissions).toEqual({ contents: 'read' })
  })

  it('CI에서 사이트 조립·배포·알림을 실행하지 않는다', () => {
    const text = readFileSync(path, 'utf8')
    expect(text).not.toMatch(/site:build|site:scan|e2e:site|upload-pages-artifact|deploy-pages|notify-slack|SLACK_/)
    expect(workflow.permissions).toEqual({ contents: 'read' })
  })

  it('CI에서 rc 실행·검사를 하지 않는다', () => {
    const steps = Object.values(workflow.jobs).flatMap(job => job.steps)
    expect(runs.filter(run => /e2e:rc|project=rc|check-rc-results/.test(run ?? ''))).toEqual([])
    expect(steps.filter(step => String(step.with?.name ?? '').includes('rc'))).toEqual([])
  })
})
