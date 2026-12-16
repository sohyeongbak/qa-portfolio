import { expect, test, type Page } from '@playwright/test'

const NOW = '2027-01-18T10:00:00+09:00'

test.beforeEach(async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1', route => route.abort())
})

const summaryValue = (page: Page, label: string) =>
  page.locator('dt', { hasText: label }).locator('xpath=following-sibling::dd[1]')

test('[사이트] 첫 화면 링크·실행 요약과 lumi 실행', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '루미 QA 포트폴리오' })).toBeVisible()
  await expect(page.getByText('모든 데이터는 가상입니다.').first()).toBeVisible()

  const nav = page.getByRole('navigation', { name: '포트폴리오 둘러보기' })
  for (const name of ['대상 앱 · stable', '결함 심은 앱 · rc', '검증 관리 앱 · qa-hub', '최신 리포트 3종']) {
    await expect(nav.getByRole('link', { name })).toBeVisible()
  }
  await expect(nav.getByText('demo@qa-portfolio.dev')).toBeVisible()

  await expect(page.getByRole('heading', { name: '최근 실행 요약' })).toBeVisible()
  await expect(summaryValue(page, 'stable 통과/전체')).toHaveText(/^(\d+\/\d+|실행 안 됨)$/)
  await expect(summaryValue(page, 'rc 탐지 키 수')).toHaveText(/^(\d\/7|실행 안 됨)$/)
  await expect(summaryValue(page, 'hub 통과/전체')).toHaveText(/^(\d+\/\d+|실행 안 됨)$/)
  await expect(summaryValue(page, '실행 시각 KST')).toContainText('KST')
  await expect(summaryValue(page, '커밋')).not.toBeEmpty()
  await expect(summaryValue(page, '실행 링크')).not.toBeEmpty()

  await nav.getByRole('link', { name: '대상 앱 · stable' }).click()
  await expect(page).toHaveURL(/\/lumi\/$/)
  await page.goto(`/lumi/?now=${NOW}`)
  await expect(page.getByTestId('chat-input')).toBeVisible()
  await expect(page.getByTestId('build-badge')).toHaveText('stable')
  await page.getByTestId('chat-input').fill('금요일 3시 팀 회의 등록해줘')
  await page.getByTestId('chat-send').click()
  const reply = page.getByTestId('msg-assistant').last()
  await expect(reply).toContainText('1월 22일(금) 오후 3:00')
  await expect(reply).toContainText('팀 회의')
  await expect(page.getByTestId('trace-tool-call')).toHaveCount(0)

  await page.goto('/')
  await page.getByRole('navigation', { name: '포트폴리오 둘러보기' }).getByRole('link', { name: '결함 심은 앱 · rc' }).click()
  await expect(page).toHaveURL(/\/lumi-rc\/$/)
  await page.goto(`/lumi-rc/?now=${NOW}`)
  await expect(page.getByTestId('build-badge')).toHaveText('rc')
})

test('[사이트] 허브 로그인과 stable 리포트 링크', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('navigation', { name: '포트폴리오 둘러보기' }).getByRole('link', { name: '검증 관리 앱 · qa-hub' }).click()
  await expect(page).toHaveURL(/\/hub\/#\/login$/)
  await expect(page.getByTestId('login-demo')).toBeVisible()
  await expect(page.getByTestId('nav-sprint')).toHaveCount(0)

  await page.goto('/')
  await page.locator('#reports').getByRole('link', { name: 'stable 리포트' }).click()
  await expect(page).toHaveURL(/\/reports\/stable\/$/)
  await expect(page).toHaveTitle(/Playwright Test Report/)
})
