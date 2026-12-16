import { expect, test } from '@playwright/test'

const REQUIREMENT_HEADINGS = [
  /^요건 A\. 단일 발화 일정 등록/,
  /^요건 B\. 멀티턴 컨텍스트 유지/,
  /^요건 C\. tool call 동작/,
  /^요건 D\. 최신성·할루시네이션/,
  /^요건 E\. 모델 교체 회귀/,
]

test('[사이트] 로그인 전 접근 제한과 데모 로그인', async ({ page }) => {
  await page.goto('/#/sprint')
  await expect(page).toHaveURL(/#\/login$/)
  await expect(page.getByTestId('login-demo')).toBeVisible()
  await expect(page.getByTestId('nav-sprint')).toHaveCount(0)

  await page.getByTestId('login-demo').click()
  await expect(page).toHaveURL(/#\/sprint$/)
  await expect(page.getByRole('heading', { name: '[2027-S03] 대화형 일정 등록 v1.2 검증' })).toBeVisible()
  for (const name of REQUIREMENT_HEADINGS) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  await expect(page.locator('.account').getByText('demo@qa-portfolio.dev')).toBeVisible()
  await expect(page.locator('.account').getByText('읽기 전용', { exact: true })).toBeVisible()
})

test('[사이트] 비밀번호가 틀리면 오류를 안내한다', async ({ page }) => {
  await page.goto('/#/login')
  await page.getByTestId('login-email').fill('demo@qa-portfolio.dev')
  await page.getByTestId('login-password').fill('wrong-password-0000')
  await page.getByTestId('login-submit').click()

  const error = page.getByTestId('login-error')
  await expect(error).toBeVisible()
  await expect(error).toHaveText('이메일 또는 비밀번호가 올바르지 않습니다.')
  await expect(page).toHaveURL(/#\/login$/)
  await expect(page.getByTestId('nav-sprint')).toHaveCount(0)
})
