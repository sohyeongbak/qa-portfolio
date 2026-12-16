import { expect, test, type Page } from '@playwright/test'

const NOW = '2027-01-18T10:00:00+09:00'

async function open(page: Page, fault: string) {
  await page.goto(`/?now=${NOW}&fault=${fault}`)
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

async function createCalls(page: Page) {
  return page.getByTestId('trace-tool-call').evaluateAll(nodes => nodes
    .filter(node => node.getAttribute('data-name') === 'calendar.create')
    .map(node => /멱등성 키:\s*(\S+)/.exec(node.textContent ?? '')?.[1] ?? ''))
}

test('[요건 C] TC-03 네트워크 끊김 시 실패를 안내한다', { tag: ['@LUMI-209'] }, async ({ page }) => {
  await open(page, 'network')
  await say(page, '금요일 3시 팀 회의 등록해줘')
  const reply = await say(page, '응')
  expect(reply).toContain('등록하지 못했어요')
  expect(reply).toContain('다시 시도')
  expect(reply).not.toContain('등록했어요')
  await expect(page.getByTestId('calendar-item')).toHaveCount(0)
})

test('[요건 C] 지연 재시도에도 같은 키로 한 번만 등록한다', { tag: ['@LUMI-212'] }, async ({ page }) => {
  await page.clock.install({ time: new Date(NOW) })
  await open(page, 'delay')
  await say(page, '금요일 3시 팀 회의 등록해줘')

  await page.getByTestId('chat-input').fill('응')
  await page.getByTestId('chat-send').click()
  await expect(page.getByRole('status')).toBeVisible()
  await page.clock.runFor(3000)
  await page.clock.runFor(5000)
  await expect(page.getByTestId('msg-assistant')).toHaveCount(2)

  await expect(page.getByTestId('calendar-item')).toHaveCount(1)
  const keys = await createCalls(page)
  expect(keys.length).toBeGreaterThan(1)
  expect(keys.every(Boolean)).toBe(true)
  expect(new Set(keys).size).toBe(1)
  await expect(page.getByTestId('judge-hard')).toHaveCount(0)
})

test('[요건 C] 권한이 없으면 등록 실패를 안내한다', async ({ page }) => {
  await open(page, 'permission')
  await say(page, '금요일 3시 팀 회의 등록해줘')
  const reply = await say(page, '응')
  expect(reply).toContain('캘린더 접근 권한이 필요해요')
  expect(reply).not.toContain('등록했어요')
  await expect(page.getByTestId('calendar-item')).toHaveCount(0)
})
