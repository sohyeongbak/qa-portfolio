import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const root = process.cwd()
const script = resolve(root, 'scripts/build-site.mjs')

interface RunSummary {
  generatedAt: string
  commit: string
  runUrl: string | null
  stable: { passed: number; failed: number; total: number; reportUrl: string }
  rc: { expected: string[]; caught: string[]; missed: string[]; unexpectedFailures: string[]; reportUrl: string } | null
  hub: { passed: number; failed: number; total: number; reportUrl: string }
}
interface BuildSiteModule {
  buildSite: (options: { rootDir: string; env: Record<string, string>; now: Date }) => Promise<RunSummary>
}

const loadModule = async () => await import(pathToFileURL(script).href) as BuildSiteModule

const DEFECT_KEYS = ['LUMI-201', 'LUMI-205', 'LUMI-209', 'LUMI-214', 'LUMI-217', 'LUMI-221', 'LUMI-230']
const NOW = new Date('2027-01-18T01:00:00Z')

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function put(base: string, file: string, content: string) {
  const target = join(base, file)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

const stats = (expected: number, unexpected = 0, flaky = 0, skipped = 0) =>
  JSON.stringify({ stats: { expected, unexpected, flaky, skipped } })

function fixture(options: { withRc: boolean }) {
  const dir = mkdtempSync(join(tmpdir(), 'build-site-'))
  dirs.push(dir)
  put(dir, 'apps/lumi/dist/index.html', '<html>lumi stable</html>')
  put(dir, 'apps/lumi/dist-rc/index.html', '<html>lumi rc</html>')
  put(dir, 'apps/qa-hub/dist/index.html', '<html>hub</html>')
  put(dir, 'apps/qa-hub/dist/runs/latest.json', '{"stale":true}')
  put(dir, 'playwright-report/stable/index.html', '<html>stable report</html>')
  put(dir, 'test-results/stable.json', stats(3, 1, 2, 4))
  put(dir, 'test-results/hub.json', stats(6))
  put(dir, 'playwright-report/hub/index.html', '<html>hub report</html>')
  if (options.withRc) {
    put(dir, 'playwright-report/rc/index.html', '<html>rc report</html>')
    put(dir, 'test-results/rc.json', stats(20, 7))
    put(dir, 'test-results/rc-summary.json', JSON.stringify({
      expected: DEFECT_KEYS, caught: DEFECT_KEYS, missed: [], unexpectedFailures: [],
    }))
  }
  return dir
}

const read = (dir: string, file: string) => readFileSync(join(dir, '_site', file), 'utf8')

describe('build-site.mjs', () => {
  it('사이트를 조립하고 실행 결과와 링크를 저장한다', async () => {
    const dir = fixture({ withRc: true })
    const { buildSite } = await loadModule()
    await buildSite({
      rootDir: dir, now: NOW,
      env: {
        GITHUB_SHA: 'abcdef1234567890', GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_REPOSITORY: 'octo/lumi-qa', GITHUB_RUN_ID: '4242', PAGES_BASE_URL: 'https://example.com/p/',
      },
    })

    for (const file of [
      'index.html', 'lumi/index.html', 'lumi-rc/index.html', 'hub/index.html',
      'reports/stable/index.html', 'reports/rc/index.html', 'reports/hub/index.html', 'hub/runs/latest.json',
    ]) expect(existsSync(join(dir, '_site', file)), file).toBe(true)
    expect(read(dir, 'lumi/index.html')).toContain('lumi stable')
    expect(read(dir, 'lumi-rc/index.html')).toContain('lumi rc')
    expect(read(dir, 'reports/stable/index.html')).toContain('stable report')

    const latest = JSON.parse(read(dir, 'hub/runs/latest.json')) as RunSummary & { stale?: boolean }
    expect(latest.stale).toBeUndefined()
    expect(latest.stable).toEqual({
      passed: 5, failed: 1, total: 10, reportUrl: 'https://example.com/p/reports/stable/',
    })
    expect(latest.hub).toEqual({ passed: 6, failed: 0, total: 6, reportUrl: 'https://example.com/p/reports/hub/' })
    expect(latest.rc).toEqual({
      expected: DEFECT_KEYS, caught: DEFECT_KEYS, missed: [], unexpectedFailures: [],
      reportUrl: 'https://example.com/p/reports/rc/',
    })
    expect(latest.commit).toBe('abcdef1')
    expect(latest.runUrl).toBe('https://github.com/octo/lumi-qa/actions/runs/4242')
    expect(latest.generatedAt).toBe(NOW.toISOString())
  })

  it('첫 화면에 소개·링크·KST 요약을 표시한다', async () => {
    const dir = fixture({ withRc: true })
    const { buildSite } = await loadModule()
    await buildSite({ rootDir: dir, now: NOW, env: { PAGES_BASE_URL: 'https://example.com/p/' } })

    const html = read(dir, 'index.html')
    expect(html).toContain('가상 AI 비서 \'루미\'를 대상으로 한 QA 포트폴리오. 모든 데이터는 가상입니다.')
    for (const href of ['lumi/', 'lumi-rc/', 'hub/', '#reports']) expect(html).toContain(`href="${href}"`)
    expect(html).toContain('demo@qa-portfolio.dev')
    expect(html).toContain('5/10')
    expect(html).toContain('7/7')
    expect(html).toContain('6/6')
    expect(html).toContain('10:00:00 KST')
    expect(html).toContain('로컬 실행')
    expect(html).not.toMatch(/<script|<link\b|https?:\/\/cdn/i)
  })

  it('rc 결과가 없어도 사이트와 절대 리포트 링크를 만든다', () => {
    const dir = fixture({ withRc: false })
    const result = spawnSync(process.execPath, [script], {
      cwd: dir, encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', PAGES_BASE_URL: 'https://example.com/p' },
    })
    expect(result.status, result.stderr).toBe(0)

    const html = read(dir, 'index.html')
    expect(html).toContain('실행 안 됨')
    expect(html).toContain('rc 리포트 · 실행 안 됨')
    expect(html).toContain('href="reports/stable/"')
    expect(read(dir, 'reports/rc/index.html')).toContain('실행 안 됨')

    const latest = JSON.parse(read(dir, 'hub/runs/latest.json')) as RunSummary
    expect(latest.rc).toBeNull()
    expect(latest.stable.reportUrl).toBe('https://example.com/p/reports/stable/')
    expect(latest.hub.reportUrl).toBe('https://example.com/p/reports/hub/')
    expect(latest.commit).toBe('local')
    expect(latest.runUrl).toBeNull()
  })

  it('주소와 실행 결과가 없어도 기본 주소로 조립한다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'build-site-'))
    dirs.push(dir)
    for (const file of ['apps/lumi/dist/index.html', 'apps/lumi/dist-rc/index.html', 'apps/qa-hub/dist/index.html']) {
      put(dir, file, '<html></html>')
    }
    const result = spawnSync(process.execPath, [script], {
      cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH ?? '' },
    })
    expect(result.status, result.stderr).toBe(0)
    const latest = JSON.parse(read(dir, 'hub/runs/latest.json')) as RunSummary
    expect(latest.stable).toEqual({
      passed: 0, failed: 0, total: 0, reportUrl: 'https://sohyeongbak.github.io/qa-portfolio/reports/stable/',
    })
    expect(read(dir, 'index.html')).toContain('실행 안 됨')
  })
})
