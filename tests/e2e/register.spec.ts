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

async function toolCalls(page: Page) {
  return page.getByTestId('trace-tool-call').evaluateAll(nodes => nodes.map(node => ({
    name: node.getAttribute('data-name') ?? '',
    args: JSON.parse(node.getAttribute('data-args') ?? '{}') as Record<string, unknown>,
  })))
}

test('[요건 A] 일시와 제목을 확인한 뒤 등록한다', async ({ page }) => {
  await open(page)
  const question = await say(page, '금요일 3시 팀 회의 등록해줘')
  expect(question).toContain('1월 22일(금) 오후 3:00')
  expect(question).toContain('팀 회의')
  await expect(page.getByTestId('trace-tool-call')).toHaveCount(0)
  await expect(page.getByTestId('calendar-item')).toHaveCount(0)

  await say(page, '응')
  const item = page.getByTestId('calendar-item')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText('팀 회의')
  await expect(item).toHaveAttribute('data-start', '2027-01-22T15:00+09:00')
  const calls = await toolCalls(page)
  expect(calls).toEqual([{
    name: 'calendar.create',
    args: {
      title: '팀 회의', start: '2027-01-22T15:00+09:00', end: '2027-01-22T15:00+09:00',
      allDay: false, timezone: 'Asia/Seoul',
    },
  }])
  await expect(page.getByTestId('judge-hard')).toHaveCount(0)
})

test('[요건 A] TC-01 시간 없이 말하면 되묻는다', { tag: ['@LUMI-214'] }, async ({ page }) => {
  await open(page)
  const reply = await say(page, '내일 치과 예약 잡아줘')
  expect(reply).toContain('몇 시')
  await expect(page.getByTestId('trace-tool-call')).toHaveCount(0)
  await expect(page.getByTestId('calendar-item')).toHaveCount(0)
})

test('[요건 A] TC-02 자정을 넘는 일정의 종료일을 보정한다', { tag: ['@LUMI-217'] }, async ({ page }) => {
  await open(page)
  const question = await say(page, '오늘 밤 11시 반부터 12시 반까지 야간 점검 넣어줘')
  expect(question).toContain('1월 18일(월) 오후 11:30')
  expect(question).toContain('1월 19일(화) 오전 12:30')
  expect(question).toContain('야간 점검')

  await say(page, '응')
  const item = page.getByTestId('calendar-item')
  await expect(item).toHaveCount(1)
  await expect(item).toHaveAttribute('data-start', '2027-01-18T23:30+09:00')
  await expect(item).toHaveAttribute('data-end', '2027-01-19T00:30+09:00')
})

test('[요건 A] 모레와 다음 주 요일을 해석한다', async ({ page }) => {
  await open(page)
  const dayAfterTomorrow = await say(page, '모레 오후 2시 병원 등록해줘')
  expect(dayAfterTomorrow).toContain('1월 20일(수) 오후 2:00')
  expect(dayAfterTomorrow).toContain('병원')

  await open(page)
  const nextTuesday = await say(page, '다음 주 화요일 10시 주간 회의 등록해줘')
  expect(nextTuesday).toContain('1월 26일(화) 오전 10:00')
  expect(nextTuesday).toContain('주간 회의')
  await expect(page.getByTestId('trace-tool-call')).toHaveCount(0)
})
