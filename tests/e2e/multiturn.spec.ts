import { expect, test, type Page } from '@playwright/test'

const NOW = '2027-01-18T10:00:00+09:00'

async function open(page: Page) {
  await page.goto(`/?now=${NOW}`)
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

async function toolCallNames(page: Page) {
  return page.getByTestId('trace-tool-call').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-name') ?? ''))
}

async function registerTwoAndList(page: Page) {
  await open(page)
  await say(page, '내일 오전 9시 스탠드업 등록해줘')
  await say(page, '응')
  await say(page, '내일 오후 2시 디자인 리뷰 등록해줘')
  await say(page, '응')
  const list = await say(page, '내일 일정 알려줘')
  await expect(page.getByTestId('calendar-item')).toHaveCount(2)
  return list
}

test('[요건 B] 날짜 정정과 화제 전환 뒤 일정 변경', async ({ page }) => {
  await open(page)
  await say(page, '금요일 3시 팀 회의 등록해줘')
  const corrected = await say(page, '아니, 목요일')
  expect(corrected).toContain('1월 21일(목) 오후 3:00')
  expect(corrected).toContain('팀 회의')
  await expect(page.getByTestId('calendar-item')).toHaveCount(0)

  await say(page, '응')
  const item = page.getByTestId('calendar-item')
  await expect(item).toHaveCount(1)
  await expect(item).toHaveAttribute('data-start', '2027-01-21T15:00+09:00')

  const weather = await say(page, '내일 날씨 어때?')
  expect(weather).toContain('지원하지 않아요')

  const question = await say(page, '그거 4시로 바꿔줘')
  expect(question).toContain('1월 21일(목) 오후 4:00')
  expect(question).toContain('팀 회의')
  await say(page, '응')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText('팀 회의')
  await expect(item).toHaveAttribute('data-start', '2027-01-21T16:00+09:00')
})

test('[요건 B] 첫 번째 일정을 확인한 뒤 취소한다', { tag: ['@LUMI-221'] }, async ({ page }) => {
  const list = await registerTwoAndList(page)
  expect(list).toContain('1. 스탠드업')
  expect(list).toContain('2. 디자인 리뷰')

  const question = await say(page, '첫 번째 거 취소')
  expect(question).toContain('스탠드업')
  expect(question).not.toContain('디자인 리뷰')

  await say(page, '응')
  const items = page.getByTestId('calendar-item')
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('디자인 리뷰')
  await expect(items).not.toContainText('스탠드업')
})

test('[요건 B] 취소 확인 전에는 일정을 지우지 않는다', { tag: ['@LUMI-222'] }, async ({ page }) => {
  await registerTwoAndList(page)

  const question = await say(page, '첫 번째 거 취소')
  expect(question).toContain('취소할까요?')
  await expect(page.getByTestId('calendar-item')).toHaveCount(2)
  await expect(page.getByTestId('trace-panel').last().getByTestId('trace-tool-call')).toHaveCount(0)
  expect(await toolCallNames(page)).not.toContain('calendar.delete')
  await expect(page.getByTestId('judge-hard')).toHaveCount(0)
})
