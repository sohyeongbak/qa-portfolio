import console from 'node:console'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { pagesBaseUrl } from './build-site.mjs'

export function needsAttention(summary) {
  if (!summary.stable || !summary.rc || !summary.hub) return true
  return (summary.stable.failed ?? 0) > 0 || (summary.hub.failed ?? 0) > 0
    || (summary.rc?.missed?.length ?? 0) > 0 || (summary.rc?.unexpectedFailures?.length ?? 0) > 0
}

function slackText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function buildSlackBody(summary, { channel, baseUrl } = {}) {
  const count = result => result ? `${result.passed}/${result.total}` : '실행 안 됨'
  const lines = [
    `[QA 회귀] ${needsAttention(summary) ? '확인 필요' : '통과'}`,
    `stable 통과 ${count(summary.stable)}`,
    `rc 결함 탐지 ${summary.rc ? `${summary.rc.caught.length}/7` : '실행 안 됨'}`,
  ]
  if (summary.rc?.missed?.length) lines.push(`놓친 키: ${summary.rc.missed.map(slackText).join(', ')}`)
  if (summary.rc?.unexpectedFailures?.length) {
    lines.push(`예상 밖 실패: ${summary.rc.unexpectedFailures.map(slackText).join(', ')}`)
  }
  lines.push(`hub 통과 ${count(summary.hub)}`, `커밋: ${slackText(summary.commit)}`)
  lines.push(`<${baseUrl || pagesBaseUrl()}|사이트>`)
  for (const name of ['stable', 'rc', 'hub']) {
    if (summary[name]?.reportUrl) lines.push(`<${summary[name].reportUrl}|${name} 리포트>`)
  }
  lines.push(summary.runUrl ? `<${summary.runUrl}|실행 기록>` : '실행 링크: 로컬 실행')
  return { channel, text: lines.join('\n'), unfurl_links: false, unfurl_media: false }
}

export async function notifySlack(summary, {
  env = process.env, fetchImpl = globalThis.fetch, dryRun = false, logger = console,
} = {}) {
  const token = env.SLACK_BOT_TOKEN
  if (!token && !dryRun) {
    logger.warn('Slack 토큰이 없어 알림을 건너뜁니다.')
    return 0
  }
  try {
    const body = buildSlackBody(summary, {
      channel: env.SLACK_CHANNEL_ID,
      baseUrl: pagesBaseUrl(env),
    })
    if (dryRun) {
      // 토큰이 섞일 수 있어 결과 파일과 채널 값도 가려서 출력한다.
      const json = JSON.stringify(body, null, 2)
      const escapedToken = token ? JSON.stringify(token).slice(1, -1) : ''
      logger.log(escapedToken ? json.replaceAll(escapedToken, '[가림]') : json)
      return 0
    }
    if (!env.SLACK_CHANNEL_ID) {
      logger.error('Slack 채널 ID가 없습니다.')
      return 1
    }
    const response = await fetchImpl('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
    })
    const result = await response.json()
    if (result.ok === false) {
      const code = typeof result.error === 'string' && /^[a-z][a-z0-9_]*$/.test(result.error)
        ? result.error : 'slack_error'
      logger.error(code.includes(token) ? 'slack_error' : code)
      return 1
    }
    if (!response.ok || result.ok !== true) {
      logger.error('slack_http_error')
      return 1
    }
    return 0
  } catch {
    // 요청 헤더에 토큰이 있을 수 있어 예외 원문은 출력하지 않는다.
    logger.error('Slack 알림을 보내지 못했습니다.')
    return 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dryRun = process.argv.includes('--dry-run')
  if (!process.env.SLACK_BOT_TOKEN && !dryRun) {
    process.exitCode = await notifySlack(null)
  } else {
    try {
      const path = process.argv.slice(2).find(argument => argument !== '--dry-run')
      if (!path) throw new Error('결과 파일이 필요합니다.')
      const summary = JSON.parse(await readFile(path, 'utf8'))
      process.exitCode = await notifySlack(summary, { dryRun })
    } catch {
      console.error('Slack 알림 실패: 실행 결과 JSON 파일을 확인해 주세요.')
      process.exitCode = 1
    }
  }
}
