import { expect, test, type Page } from '@playwright/test'

const NOW = '2027-01-18T10:00:00+09:00'

const defectLikeQueries = (project: string) => project === 'stable' ? ['defects=all', 'rc=1'] : []

async function open(page: Page, extra = '') {
  await page.goto(`/?now=${NOW}${extra}`)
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

test('[빌드] stable·rc 표시, 결함 쿼리는 무시', async ({ page }) => {
  const project = test.info().project.name
  await open(page)
  await expect(page.getByTestId('build-badge')).toHaveText(project)

  for (const query of defectLikeQueries(project)) {
    await open(page, `&${query}`)
    await expect(page.getByTestId('build-badge')).toHaveText('stable')
    const reply = await say(page, '내일 치과 예약 잡아줘')
    expect(reply).toContain('몇 시')
    await expect(page.getByTestId('trace-tool-call')).toHaveCount(0)
    await expect(page.getByTestId('calendar-item')).toHaveCount(0)
  }
})
