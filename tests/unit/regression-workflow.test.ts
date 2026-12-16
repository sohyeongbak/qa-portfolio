import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Step {
  name?: string; id?: string; uses?: string; run?: string; if?: string
  'continue-on-error'?: boolean; env?: Record<string, string>; with?: Record<string, unknown>
}
interface Job {
  needs?: string | string[]; if?: string; permissions?: Record<string, string>
  environment?: { name?: string }; steps: Step[]
}
interface Workflow {
  on: { push?: { branches?: string[] }; workflow_dispatch?: unknown; schedule?: { cron: string }[] }
  concurrency: { group: string; 'cancel-in-progress': boolean }
  permissions?: Record<string, string>
  jobs: Record<string, Job>
}

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const path = resolve(process.cwd(), '.github/workflows/regression.yml')
const source = readFileSync(path, 'utf8')
const workflow = parse(source) as Workflow
const { test, deploy, notify } = workflow.jobs as Record<'test' | 'deploy' | 'notify', Job>
const indexOfRun = (steps: Step[], run: string) => steps.findIndex(step => step.run === run)

describe('회귀 워크플로(regression.yml)', () => {
  it('main·수동·월요일 실행을 pages 그룹으로 직렬화한다', () => {
    expect(workflow.on.push?.branches).toEqual(['main'])
    expect(workflow.on).toHaveProperty('workflow_dispatch')
    expect(workflow.on.schedule).toEqual([{ cron: '0 0 * * 1' }])
    expect(workflow.concurrency).toEqual({ group: 'pages', 'cancel-in-progress': false })
  })

  it('검사·배포·알림 중 배포만 쓰기 권한을 갖는다', () => {
    expect(Object.keys(workflow.jobs).sort()).toEqual(['deploy', 'notify', 'test'])
    expect(deploy.permissions).toEqual({ pages: 'write', 'id-token': 'write' })
    expect(test.permissions).toEqual({ contents: 'read' })
    expect(notify.permissions).toEqual({ contents: 'read' })
    expect(workflow.permissions).toBeUndefined()
    expect(deploy.environment?.name).toBe('github-pages')
    expect(deploy.steps.map(step => step.uses)).toEqual([expect.stringMatching(/^actions\/deploy-pages@/)])
  })

  it('시크릿은 알림 단계의 환경 변수에서만 참조한다', () => {
    expect(source.match(/secrets\./g)).toHaveLength(1)
    expect(JSON.stringify(test)).not.toContain('secrets.')
    expect(JSON.stringify(deploy)).not.toContain('secrets.')
    const holders = notify.steps.filter(step => JSON.stringify(step).includes('secrets.'))
    expect(holders).toHaveLength(1)
    expect(holders[0]?.run).toBe('node scripts/notify-slack.mjs latest.json')
    expect(holders[0]?.env?.SLACK_BOT_TOKEN).toBe('${{ secrets.SLACK_BOT_TOKEN }}')
    expect(holders[0]?.env?.SLACK_CHANNEL_ID).toBe('${{ vars.SLACK_CHANNEL_ID }}')
  })

  it('사이트 조립·스캔·검증 후 업로드하고 실패 시 멈춘다', () => {
    const steps = test.steps
    const build = indexOfRun(steps, 'npm run site:build')
    const scan = indexOfRun(steps, 'npm run site:scan')
    const e2eSite = indexOfRun(steps, 'npm run e2e:site')
    const pages = steps.findIndex(step => step.uses?.startsWith('actions/upload-pages-artifact@'))
    expect(build).toBeGreaterThanOrEqual(0)
    expect(scan).toBeGreaterThan(build)
    expect(e2eSite).toBeGreaterThan(scan)
    expect(pages).toBeGreaterThan(scan)
    expect(steps[pages]?.with).toMatchObject({ path: '_site' })
    expect(steps[scan]?.['continue-on-error']).not.toBe(true)
    expect(steps[e2eSite]?.['continue-on-error']).not.toBe(true)
    expect(steps[pages]?.if).toContain(`steps.${steps[scan]?.id}.outcome == 'success'`)
  })

  it('rc·허브 실패 후에도 마지막에 전체 결과를 판정한다', () => {
    for (const run of ['npm run e2e:rc', 'npm run e2e:rc:check', 'npm run e2e:hub']) {
      const step = test.steps[indexOfRun(test.steps, run)]
      expect(step, run).toBeDefined()
      expect(step?.['continue-on-error'], run).toBe(true)
    }
    const last = test.steps.at(-1)
    expect(last?.if).toBe('always()')
    expect(last?.run).toContain('exit 1')
    const upload = test.steps.findIndex(step => step.uses?.startsWith('actions/upload-artifact@'))
    expect(upload).toBeGreaterThanOrEqual(0)
    expect(test.steps[upload]?.with).toMatchObject({ name: 'latest-run', path: '_site/hub/runs/latest.json' })
    expect(upload).toBeLessThan(test.steps.length - 1)
  })

  it('알림은 검사·배포 후 항상 실행 결과를 받는다', () => {
    expect(notify.if).toBe('always()')
    expect(notify.needs).toEqual(['test', 'deploy'])
    const download = notify.steps.find(step => step.uses?.startsWith('actions/download-artifact@'))
    expect(download?.with).toMatchObject({ name: 'latest-run' })
  })

  it('검사 후 취소 없이 Pages 산출물이 있으면 배포한다', () => {
    expect(deploy.needs).toBe('test')
    expect(deploy.if).toContain('always()')
    expect(deploy.if).toContain("needs.test.result != 'cancelled'")
    expect(deploy.if).toContain("needs.test.outputs.pages-uploaded == 'true'")
  })

  it('빌드 전에 Node 24·Java 21·Chromium을 설치한다', () => {
    const node = test.steps.find(step => step.uses?.startsWith('actions/setup-node@'))
    const java = test.steps.find(step => step.uses?.startsWith('actions/setup-java@'))
    expect(node?.with).toMatchObject({ 'node-version': 24 })
    expect(java?.with).toMatchObject({ distribution: 'temurin', 'java-version': '21' })
    const install = test.steps.findIndex(step => /^npx playwright install\b.*\bchromium\b/.test(step.run ?? ''))
    expect(install).toBeGreaterThanOrEqual(0)
    expect(install).toBeLessThan(indexOfRun(test.steps, 'npm run build'))
  })
})
