import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const script = resolve(process.cwd(), 'scripts/notify-slack.mjs')

interface Summary {
  commit: string
  runUrl: string | null
  stable: { passed: number; failed: number; total: number; reportUrl: string }
  rc: { expected: string[]; caught: string[]; missed: string[]; unexpectedFailures: string[]; reportUrl: string } | null
  hub: { passed: number; failed: number; total: number; reportUrl: string }
}
interface Logger { log: (message: string) => void; warn: (message: string) => void; error: (message: string) => void }
interface NotifyModule {
  notifySlack: (summary: Summary | null, options: {
    env: Record<string, string>; fetchImpl?: unknown; dryRun?: boolean; logger: Logger
  }) => Promise<number>
}

const loadModule = async () => await import(pathToFileURL(script).href) as NotifyModule

const KEYS = ['LUMI-201', 'LUMI-205', 'LUMI-209', 'LUMI-214', 'LUMI-217', 'LUMI-221', 'LUMI-230']
const BASE = 'https://example.com/p/'
const CHANNEL = 'C0123ABCD'
const TOKEN = `xo${'xb'}-TESTTOKEN-1234567890`

const passing: Summary = {
  commit: 'abcdef1',
  runUrl: 'https://github.com/octo/lumi-qa/actions/runs/4242',
  stable: { passed: 12, failed: 0, total: 12, reportUrl: `${BASE}reports/stable/` },
  rc: { expected: KEYS, caught: KEYS, missed: [], unexpectedFailures: [], reportUrl: `${BASE}reports/rc/` },
  hub: { passed: 5, failed: 0, total: 5, reportUrl: `${BASE}reports/hub/` },
}

function capture() {
  const lines: string[] = []
  const logger: Logger = {
    log: message => lines.push(String(message)),
    warn: message => lines.push(String(message)),
    error: message => lines.push(String(message)),
  }
  return { lines, logger }
}

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function dryRun(summary: Summary, extraEnv: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'notify-slack-'))
  dirs.push(dir)
  const file = join(dir, 'latest.json')
  writeFileSync(file, JSON.stringify(summary))
  const result = spawnSync(process.execPath, [script, file, '--dry-run'], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', SLACK_CHANNEL_ID: CHANNEL, PAGES_BASE_URL: BASE, ...extraEnv },
  })
  const body = JSON.parse(result.stdout) as { channel: string; text: string }
  return { result, body, lines: body.text.split('\n') }
}

describe('notify-slack.mjs --dry-run', () => {
  it('통과 알림에 실행 요약과 관련 링크를 담는다', () => {
    const { result, body, lines } = dryRun(passing)
    expect(result.status).toBe(0)
    expect(body.channel).toBe(CHANNEL)
    expect(lines[0]).toBe('[QA 회귀] 통과')
    expect(body.text).toContain('stable 통과 12/12')
    expect(body.text).toContain('rc 결함 탐지 7/7')
    expect(body.text).toContain('hub 통과 5/5')
    expect(body.text).toContain('커밋: abcdef1')
    expect(body.text).toContain(`<${BASE}|사이트>`)
    for (const name of ['stable', 'rc', 'hub']) expect(body.text).toContain(`<${BASE}reports/${name}/|${name} 리포트>`)
    expect(body.text).toContain('<https://github.com/octo/lumi-qa/actions/runs/4242|실행 기록>')
    expect(body.text).not.toContain('놓친 키')
  })

  it('rc 미탐지가 있으면 확인 필요와 실패 내역을 담는다', () => {
    const rc = {
      ...passing.rc!, caught: KEYS.slice(1), missed: ['LUMI-201'], unexpectedFailures: ['[요건 B] 깨진 테스트'],
    }
    const { lines, body } = dryRun({ ...passing, rc })
    expect(lines[0]).toBe('[QA 회귀] 확인 필요')
    expect(body.text).toContain('rc 결함 탐지 6/7')
    expect(body.text).toContain('놓친 키: LUMI-201')
    expect(body.text).toContain('예상 밖 실패: [요건 B] 깨진 테스트')
  })

  it('stable이나 hub 실패가 있으면 확인 필요, rc 결과가 없으면 실행 안 됨', () => {
    const stableFailed = dryRun({ ...passing, stable: { ...passing.stable, passed: 11, failed: 1 } })
    expect(stableFailed.lines[0]).toBe('[QA 회귀] 확인 필요')
    const hubFailed = dryRun({ ...passing, hub: { ...passing.hub, passed: 4, failed: 1 } })
    expect(hubFailed.lines[0]).toBe('[QA 회귀] 확인 필요')
    const noRc = dryRun({ ...passing, rc: null })
    expect(noRc.body.text).toContain('rc 결함 탐지 실행 안 됨')
    expect(noRc.lines[0]).toBe('[QA 회귀] 확인 필요')
  })

  it('놓친 키만 있어도, 예상 밖 실패만 있어도 각각 확인 필요', () => {
    const missedOnly = dryRun({ ...passing, rc: { ...passing.rc!, caught: KEYS.slice(1), missed: ['LUMI-201'], unexpectedFailures: [] } })
    expect(missedOnly.lines[0]).toBe('[QA 회귀] 확인 필요')
    const unexpectedOnly = dryRun({ ...passing, rc: { ...passing.rc!, missed: [], unexpectedFailures: ['[요건 B] 깨진 테스트'] } })
    expect(unexpectedOnly.lines[0]).toBe('[QA 회귀] 확인 필요')
  })

  it('토큰이 환경에 있어도 출력에 토큰 값이 없고 종료 0', () => {
    const { result } = dryRun({ ...passing, commit: TOKEN }, { SLACK_BOT_TOKEN: TOKEN })
    expect(result.status).toBe(0)
    expect(result.stdout).not.toContain(TOKEN)
    expect(result.stderr).not.toContain(TOKEN)
  })
})

describe('notify-slack.mjs 전송', () => {
  it('토큰이 없으면 fetch 호출 없이 종료 0, 경고만 출력', async () => {
    const { notifySlack } = await loadModule()
    const fetchImpl = vi.fn()
    const { lines, logger } = capture()
    const status = await notifySlack(passing, { env: { SLACK_CHANNEL_ID: CHANNEL }, fetchImpl, logger })
    expect(status).toBe(0)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(lines).toHaveLength(1)
  })

  it('토큰 없이 CLI를 실행해도 종료 0', () => {
    const result = spawnSync(process.execPath, [script, join(tmpdir(), 'missing-latest.json')], {
      encoding: 'utf8', env: { PATH: process.env.PATH ?? '', SLACK_CHANNEL_ID: CHANNEL },
    })
    expect(result.status).toBe(0)
  })

  it('Bearer 토큰으로 전송하고 토큰 없이 성공을 출력한다', async () => {
    const { notifySlack } = await loadModule()
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }))
    const { lines, logger } = capture()
    const status = await notifySlack(passing, {
      env: { SLACK_BOT_TOKEN: TOKEN, SLACK_CHANNEL_ID: CHANNEL, PAGES_BASE_URL: BASE }, fetchImpl, logger,
    })
    expect(status).toBe(0)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, { method: string; headers: Record<string, string>; body: string }]
    expect(url).toBe('https://slack.com/api/chat.postMessage')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(init.body)).toMatchObject({ channel: CHANNEL })
    expect(init.body).not.toContain(TOKEN)
    expect(lines.join('\n')).not.toContain(TOKEN)
  })

  it('채널 오류는 종료 1과 오류 코드만 출력한다', async () => {
    const { notifySlack } = await loadModule()
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ ok: false, error: 'channel_not_found' }) }))
    const { lines, logger } = capture()
    const status = await notifySlack(passing, {
      env: { SLACK_BOT_TOKEN: TOKEN, SLACK_CHANNEL_ID: CHANNEL }, fetchImpl, logger,
    })
    expect(status).toBe(1)
    expect(lines.join('\n')).toContain('channel_not_found')
    expect(lines.join('\n')).not.toContain(TOKEN)
  })

  it('네트워크 예외에도 토큰을 숨기고 종료 1을 반환한다', async () => {
    const { notifySlack } = await loadModule()
    const fetchImpl = vi.fn(async () => { throw new Error(`Authorization: Bearer ${TOKEN} 연결 실패`) })
    const { lines, logger } = capture()
    const status = await notifySlack(passing, {
      env: { SLACK_BOT_TOKEN: TOKEN, SLACK_CHANNEL_ID: CHANNEL }, fetchImpl, logger,
    })
    expect(status).toBe(1)
    expect(lines.join('\n')).not.toContain(TOKEN)
  })
})
