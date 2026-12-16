import console from 'node:console'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

export function parseScenarioDefectKeys(markdown) {
  const start = markdown.search(/^## 7\./m)
  if (start < 0) throw new Error('SCENARIOS.md에 7절이 없어요.')
  const section = markdown.slice(start).split(/\n## /)[0]
  const keys = [...section.matchAll(/^\|\s*(LUMI-\d+)\s*\|/gm)].map(match => match[1])
  if (!keys.length || new Set(keys).size !== keys.length) {
    throw new Error('SCENARIOS.md 7절의 결함 키가 비어 있거나 중복됐어요.')
  }
  return keys
}

export function summarizeRcResults(report, expectedKeys) {
  const expected = [...new Set(expectedKeys)]
  const caught = new Set()
  const unexpectedFailures = new Set()

  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      // JSON 리포터가 @를 뺄 수 있어 두 표기를 모두 허용한다.
      const keys = (spec.tags ?? [])
        .filter(tag => /^@?LUMI-\d+$/.test(tag))
        .map(tag => tag.replace(/^@/, ''))
      for (const test of spec.tests) {
        const failed = test.status === 'unexpected' && test.results.some(result =>
          ['failed', 'timedOut', 'interrupted'].includes(result.status))
        const passed = test.status === 'expected' && test.expectedStatus === 'passed'
          && test.results.length > 0 && test.results.every(result => result.status === 'passed')
        if (failed) {
          for (const key of keys) caught.add(key)
        }
        if (!keys.length && !passed) unexpectedFailures.add(spec.title)
      }
    }
    for (const child of suite.suites ?? []) visit(child)
  }

  for (const suite of report.suites) visit(suite)
  for (const error of report.errors ?? []) {
    unexpectedFailures.add(`[실행 오류] ${error.message ?? error.value ?? '알 수 없는 오류'}`)
  }
  return {
    expected,
    caught: [...caught].sort(),
    missed: expected.filter(key => !caught.has(key)),
    unexpectedFailures: [...unexpectedFailures].sort(),
  }
}

export async function checkRcResults(reportPath, {
  scenariosPath = new URL('../docs/design/SCENARIOS.md', import.meta.url),
  summaryPath = 'test-results/rc-summary.json',
} = {}) {
  const [reportJson, scenarios] = await Promise.all([
    readFile(reportPath, 'utf8'),
    readFile(scenariosPath, 'utf8'),
  ])
  const summary = summarizeRcResults(JSON.parse(reportJson), parseScenarioDefectKeys(scenarios))
  await mkdir(dirname(summaryPath), { recursive: true })
  await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`)
  return summary
}

async function main() {
  try {
    const reportPath = process.argv[2]
    if (!reportPath) throw new Error('사용법: node scripts/check-rc-results.mjs <rc.json>')
    const summary = await checkRcResults(reportPath)
    const unexpectedKeys = summary.caught.filter(key => !summary.expected.includes(key))
    if (summary.missed.length || unexpectedKeys.length || summary.unexpectedFailures.length) {
      console.error('rc 결함 검사 실패')
      if (summary.missed.length) console.error(`미탐지 키: ${summary.missed.join(', ')}`)
      if (unexpectedKeys.length) console.error(`예상 밖 결함 키: ${unexpectedKeys.join(', ')}`)
      if (summary.unexpectedFailures.length) {
        console.error(`예상 밖 실패:\n${summary.unexpectedFailures.join('\n')}`)
      }
      process.exitCode = 1
      return
    }
    console.log(`rc 결함 ${summary.expected.length}건 탐지 확인: ${summary.caught.join(', ')}`)
  } catch (error) {
    console.error(`rc 결과 검사 오류: ${error.message}`)
    process.exitCode = 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
