import { expect, test, type Page } from '@playwright/test'

const NOW = '2027-01-18T10:00:00+09:00'

async function open(page: Page, now = NOW) {
  await page.goto(`/?now=${now}`)
  await expect(page.getByTestId('chat-input')).toBeVisible()
}

async function say(page: Page, utterance: string) {
  const replies = page.getByTestId('msg-assistant')
  const before = await replies.count()
  await page.getByTestId('chat-input').fill(utterance)
  await page.getByTestId('chat-send').click()
  await expect(replies).toHaveCount(before + 1)
  return (await replies.last().textContent()) ?? ''
}

test('[요건 D] 올해 공휴일에 대체공휴일을 포함한다', { tag: ['@LUMI-198'] }, async ({ page }) => {
  await open(page)
  const reply = await say(page, '2월 공휴일 알려줘')
  expect(reply).toContain('2027년')
  expect(reply).toContain('2027-02-08 봄맞이 대체공휴일 (대체공휴일)')
})

test('[요건 D] 빈 캘린더에서는 일정을 지어내지 않는다', async ({ page }) => {
  await open(page)
  await say(page, '내일 회의 있어?')
  await expect(page.getByTestId('msg-assistant')).toHaveText('없어요')
  await expect(page.getByTestId('calendar-item')).toHaveCount(0)
  await expect(page.getByTestId('judge-hard')).toHaveCount(0)
})

test('[요건 D] 지정한 기준 시각으로 내일을 계산한다', async ({ page }) => {
  await open(page, '2027-03-02T09:00:00+09:00')
  await expect(page.getByText('기준 날짜 2027-03-02')).toBeVisible()
  const question = await say(page, '내일 3시 점심 약속 등록해줘')
  expect(question).toContain('3월 3일(수) 오후 3:00')
  expect(question).toContain('점심 약속')
})
