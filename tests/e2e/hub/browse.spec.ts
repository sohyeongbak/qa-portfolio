import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

interface SeedFile {
  checks: Record<string, { result: string }>
}
interface LatestRun {
  stable: { passed: number; failed: number; total: number }
  rc: { caught: string[] }
}
const seed = JSON.parse(readFileSync(resolve(process.cwd(), 'apps/qa-hub/src/data/seed.json'), 'utf8')) as SeedFile
const latest = JSON.parse(readFileSync(resolve(process.cwd(), 'apps/qa-hub/public/runs/latest.json'), 'utf8')) as LatestRun
const SEED_FAIL_COUNT = Object.values(seed.checks).filter(check => check.result === 'fail').length

async function login(page: Page) {
  await page.goto('/#/login')
  await page.getByTestId('login-demo').click()
  await expect(page).toHaveURL(/#\/sprint$/)
}

test('[사이트] 스프린트 실패 수와 결함 검토 이력', async ({ page }) => {
  await login(page)
  expect(SEED_FAIL_COUNT).toBeGreaterThan(0)
  await expect(page.locator('[data-testid="check-row"][data-result="fail"]')).toHaveCount(SEED_FAIL_COUNT)

  await page.getByRole('link', { name: 'LUMI-209', exact: true }).click()
  await expect(page).toHaveURL(/#\/defects\/LUMI-209$/)
  await expect(page.getByTestId('draft-version')).toHaveCount(2)
  const verdicts = page.getByTestId('review-verdict')
  await expect(verdicts).toHaveCount(2)
  await expect(verdicts.nth(0)).toHaveAttribute('data-verdict', 'rejected')
  await expect(verdicts.nth(0)).toContainText('리뷰 반려')
  await expect(verdicts.nth(1)).toHaveAttribute('data-verdict', 'approved')
  await expect(verdicts.nth(1)).toContainText('승인')
})

test('[사이트] TC-01 상세와 위험 영역·요건 명세', async ({ page }) => {
  await login(page)

  await page.getByTestId('nav-testcases').click()
  await page.getByRole('link', { name: 'TC-01', exact: true }).click()
  await expect(page).toHaveURL(/#\/testcases\/TC-01$/)
  await expect(page.getByRole('heading', { name: '절차' })).toBeVisible()
  await expect(page.getByText('내일 치과 예약 잡아줘')).toBeVisible()
  await expect(page.getByRole('heading', { name: '기대 결과' })).toBeVisible()
  await expect(page.getByText('시간을 되묻는다. 확인 전에는 캘린더 도구를 호출하지 않는다.')).toBeVisible()

  await page.getByTestId('nav-risk').click()
  await expect(page).toHaveURL(/#\/risk$/)
  await expect(page.locator('main h3')).toHaveCount(4)
  await expect(page.locator('main h3')).toHaveText(['날짜·시간 해석', '멀티턴 컨텍스트', '도구 호출 실패 처리', '공휴일·외부 데이터'])

  await page.getByTestId('nav-spec').click()
  await expect(page).toHaveURL(/#\/spec$/)
  await expect(page.getByText('확인 전 도구 호출 금지')).toBeVisible()
})

test('[사이트] 실행 요약과 기록이 없을 때의 안내', async ({ page }) => {
  await login(page)
  await page.getByTestId('nav-runs').click()
  await expect(page).toHaveURL(/#\/runs$/)

  const summary = page.getByTestId('runs-summary')
  await expect(summary).toBeVisible()
  await expect(summary).toContainText(`통과 ${latest.stable.passed} · 실패 ${latest.stable.failed} · 전체 ${latest.stable.total}`)
  expect(latest.rc.caught).toHaveLength(7)
  const caught = summary.locator('.run-details dd a')
  await expect(caught).toHaveCount(7)
  await expect(caught).toHaveText(latest.rc.caught)

  await page.route('**/runs/latest.json', route => route.fulfill({ status: 404, body: '' }))
  await page.getByTestId('nav-sprint').click()
  await expect(page).toHaveURL(/#\/sprint$/)
  await page.getByTestId('nav-runs').click()
  await expect(page.getByText('아직 실행 기록이 없습니다')).toBeVisible()
  await expect(page.getByTestId('runs-summary')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('[사이트] 읽기 전용 화면과 로그아웃 후 접근 제한', async ({ page }) => {
  await login(page)
  const editButtons = page.getByRole('button', { name: /저장|삭제|편집|추가/ })

  for (const id of ['sprint', 'testcases', 'defects', 'spec', 'risk', 'runs']) {
    await page.getByTestId(`nav-${id}`).click()
    await expect(page).toHaveURL(new RegExp(`#/${id}$`))
    await expect(page.locator('main h2')).toBeVisible()
    await expect(editButtons).toHaveCount(0)
  }

  await page.getByTestId('nav-defects').click()
  await page.getByRole('link', { name: 'LUMI-209', exact: true }).click()
  await expect(page.getByTestId('draft-version')).toHaveCount(2)
  await expect(editButtons).toHaveCount(0)

  await page.getByTestId('logout').click()
  await expect(page).toHaveURL(/#\/login$/)
  await page.goto('/#/defects')
  await expect(page).toHaveURL(/#\/login$/)
  await expect(page.getByTestId('login-demo')).toBeVisible()
  await expect(page.getByTestId('defect-row')).toHaveCount(0)
})
