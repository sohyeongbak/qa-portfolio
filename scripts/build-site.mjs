import console from 'node:console'
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const DEFAULT_PAGES_BASE_URL = 'https://sohyeongbak.github.io/qa-portfolio/'

export function pagesBaseUrl(env = {}) {
  const url = new URL(env.PAGES_BASE_URL || DEFAULT_PAGES_BASE_URL)
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('사이트 주소는 HTTP 또는 HTTPS여야 합니다.')
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  url.search = ''
  url.hash = ''
  return url.href
}

export function summarizeStats(report) {
  const { expected = 0, unexpected = 0, flaky = 0, skipped = 0 } = report?.stats ?? {}
  return {
    passed: expected + flaky,
    failed: unexpected,
    total: expected + unexpected + flaky + skipped,
  }
}

export function createRunSummary({ stable, rc, hub, rcSummary, env = {}, now = new Date() }) {
  const base = pagesBaseUrl(env)
  const counts = (report, name) => ({
    ...summarizeStats(report),
    reportUrl: new URL(`reports/${name}/`, base).href,
  })
  return {
    generatedAt: now.toISOString(),
    commit: env.GITHUB_SHA?.slice(0, 7) || 'local',
    runUrl: env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL.replace(/\/$/, '')}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
      : null,
    stable: counts(stable, 'stable'),
    rc: rc && rcSummary ? {
      expected: rcSummary.expected,
      caught: rcSummary.caught,
      missed: rcSummary.missed,
      unexpectedFailures: rcSummary.unexpectedFailures,
      reportUrl: new URL('reports/rc/', base).href,
    } : null,
    hub: counts(hub, 'hub'),
  }
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

export function renderIndex(summary, { results, reports }) {
  const count = name => results[name] ? `${summary[name].passed}/${summary[name].total}` : '실행 안 됨'
  const time = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'medium', hour12: false,
  }).format(new Date(summary.generatedAt))
  const reportLinks = ['stable', 'rc', 'hub'].map(name => `<li>${reports[name]
    ? `<a href="reports/${name}/">${name} 리포트</a>`
    : `${name} 리포트 · 실행 안 됨`}</li>`).join('\n')
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>루미 QA 포트폴리오</title>
  <style>
    :root { font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; color: #252525; background: #fafaf8; line-height: 1.65; color-scheme: light; }
    * { box-sizing: border-box; }
    body { max-width: 1040px; margin: 0 auto; padding: 48px; }
    h1 { font-family: 'AppleMyungjo', 'Batang', serif; font-size: 42px; font-weight: 500; letter-spacing: -.06em; margin: 0 0 12px; }
    h2 { font-size: 22px; font-weight: 500; margin: 0 0 20px; }
    p { margin: 8px 0; }
    a { color: inherit; text-underline-offset: 4px; }
    a:hover { text-decoration-thickness: 2px; }
    :focus-visible { outline: 2px solid #333; outline-offset: 4px; }
    header { padding-bottom: 28px; border-bottom: 1px solid #343430; }
    nav ol { list-style: none; margin: 0; padding: 0; }
    nav li { display: grid; grid-template-columns: 220px 1fr; gap: 16px; padding: 20px 0; border-bottom: 1px solid #deded8; }
    nav p { margin: 0; color: #686864; font-size: 14px; }
    section { margin-top: 40px; }
    dl { display: grid; grid-template-columns: 170px 1fr; gap: 12px 24px; font-size: 14px; }
    dt { color: #686864; }
    dd { margin: 0; overflow-wrap: anywhere; }
    ul { padding-left: 20px; }
    footer { margin-top: 48px; padding-top: 18px; border-top: 1px solid #c9c9c3; color: #686864; font-size: 12px; }
    @media (max-width: 640px) { body { padding: 28px 18px; } h1 { font-size: 34px; } nav li { grid-template-columns: 1fr; gap: 6px; } dl { grid-template-columns: 120px 1fr; gap: 12px; } }
  </style>
</head>
<body>
  <header>
    <h1>루미 QA 포트폴리오</h1>
    <p>가상 AI 비서 '루미'를 대상으로 한 QA 포트폴리오. 모든 데이터는 가상입니다.</p>
  </header>
  <main>
    <nav aria-label="포트폴리오 둘러보기">
      <ol>
        <li><a href="lumi/">대상 앱 · stable</a><p>안정 버전의 루미를 사용해 보세요.</p></li>
        <li><a href="lumi-rc/">결함 심은 앱 · rc</a><p>의도적으로 결함 7개를 심은 버전입니다.</p></li>
        <li><a href="hub/">검증 관리 앱 · qa-hub</a><p>읽기 전용 데모 계정: demo@qa-portfolio.dev / lumi-demo-2027<br>로그인 화면에서 ‘데모 계정으로 로그인’을 선택하세요.</p></li>
        <li><a href="#reports">최신 리포트 3종</a><p>stable · rc · hub의 Playwright 실행 결과입니다.</p></li>
      </ol>
    </nav>
    <section aria-labelledby="latest-heading">
      <h2 id="latest-heading">최근 실행 요약</h2>
      <dl>
        <dt>stable 통과/전체</dt><dd>${escapeHtml(count('stable'))}</dd>
        <dt>rc 탐지 키 수</dt><dd>${summary.rc ? `${summary.rc.caught.length}/7` : '실행 안 됨'}</dd>
        <dt>hub 통과/전체</dt><dd>${escapeHtml(count('hub'))}</dd>
        <dt>실행 시각 KST</dt><dd><time datetime="${escapeHtml(summary.generatedAt)}">${escapeHtml(time)} KST</time></dd>
        <dt>커밋</dt><dd>${escapeHtml(summary.commit)}</dd>
        <dt>실행 링크</dt><dd>${summary.runUrl ? `<a href="${escapeHtml(summary.runUrl)}">GitHub Actions 실행 기록</a>` : '로컬 실행'}</dd>
      </dl>
    </section>
    <section id="reports" aria-labelledby="reports-heading">
      <h2 id="reports-heading">최신 리포트</h2>
      <ul>${reportLinks}</ul>
    </section>
  </main>
  <footer>모든 데이터는 가상입니다. 데모 계정은 조회만 할 수 있습니다.</footer>
</body>
</html>
`
}

async function readOptionalJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

export async function buildSite({ rootDir = process.cwd(), env = process.env, now = new Date() } = {}) {
  const root = resolve(rootDir)
  const site = join(root, '_site')
  const names = ['stable', 'rc', 'hub']
  const [stable, rc, hub, rcSummary] = await Promise.all([
    ...names.map(name => readOptionalJson(join(root, 'test-results', `${name}.json`))),
    readOptionalJson(join(root, 'test-results/rc-summary.json')),
  ])
  const summary = createRunSummary({ stable, rc, hub, rcSummary, env, now })
  await rm(site, { recursive: true, force: true })
  await mkdir(site, { recursive: true })
  for (const [source, target] of [
    ['apps/lumi/dist', 'lumi'], ['apps/lumi/dist-rc', 'lumi-rc'], ['apps/qa-hub/dist', 'hub'],
  ]) {
    await cp(join(root, source), join(site, target), { recursive: true })
  }
  const reports = {}
  for (const name of names) {
    const source = join(root, 'playwright-report', name)
    const target = join(site, 'reports', name)
    reports[name] = await exists(join(source, 'index.html'))
    if (reports[name]) {
      await cp(source, target, { recursive: true })
    } else {
      await mkdir(target, { recursive: true })
      await writeFile(join(target, 'index.html'), `<!doctype html><html lang="ko"><meta charset="utf-8"><title>${name} 리포트</title><h1>${name} 리포트</h1><p>실행 안 됨</p></html>\n`)
    }
  }
  await mkdir(join(site, 'hub/runs'), { recursive: true })
  await writeFile(join(site, 'hub/runs/latest.json'), `${JSON.stringify(summary, null, 2)}\n`)
  await writeFile(join(site, 'index.html'), renderIndex(summary, {
    results: { stable: Boolean(stable), rc: Boolean(rc && rcSummary), hub: Boolean(hub) }, reports,
  }))
  return summary
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await buildSite()
    console.log('사이트 조립 완료: _site/')
  } catch {
    console.error('사이트 조립 실패: 입력 빌드와 결과 파일을 확인해 주세요.')
    process.exitCode = 1
  }
}
