import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const root = process.cwd()
const e2eDir = join(root, 'tests/e2e')
const REQUIREMENT_BY_FILE: Record<string, string> = {
  'register.spec.ts': 'A', 'multiturn.spec.ts': 'B', 'tool-call.spec.ts': 'C', 'freshness.spec.ts': 'D',
}

const specs = readdirSync(e2eDir, { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.spec.ts'))
  .map(file => ({ file, source: readFileSync(join(e2eDir, file), 'utf8') }))

// 별도 스위트인 hub와 site는 lumi의 요건·결함 규칙에서 제외한다.
const lumiSpecs = specs.filter(spec => !spec.file.includes('/'))
const siteSpecs = specs.filter(spec => spec.file.startsWith('site/'))

const titles = (source: string) =>
  [...source.matchAll(/\btest\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map(match => match[2]!)

const scenarios = readFileSync(join(root, 'docs/design/SCENARIOS.md'), 'utf8')
const section = scenarios.slice(scenarios.search(/^## 7\./m)).split(/\n## /)[0]!
const scenarioKeys = [...section.matchAll(/^\|\s*(LUMI-\d+)\s*\|/gm)].map(match => match[1]!)

describe('E2E 위생', () => {
  it('스펙 파일 5개를 읽었고 각각 테스트가 있다', () => {
    expect(lumiSpecs.map(spec => spec.file).sort()).toEqual([
      'build.spec.ts', 'freshness.spec.ts', 'multiturn.spec.ts', 'register.spec.ts', 'tool-call.spec.ts',
    ])
    for (const { file, source } of specs) expect(titles(source).length, file).toBeGreaterThan(0)
  })

  it('waitForTimeout 호출이 없다', () => {
    expect(specs.filter(({ source }) => /waitForTimeout/.test(source)).map(spec => spec.file)).toEqual([])
  })

  it('건너뛰기·only·fixme를 사용하지 않는다', () => {
    expect(specs.filter(({ source }) => /\btest\.(skip|only|fixme)\b|\.only\(/.test(source)).map(spec => spec.file)).toEqual([])
  })

  it('lumi 제목의 요건 머리말이 파일과 맞는다', () => {
    const bad: string[] = []
    for (const { file, source } of lumiSpecs.filter(spec => spec.file !== 'build.spec.ts')) {
      for (const title of titles(source)) {
        if (!title.startsWith(`[요건 ${REQUIREMENT_BY_FILE[file]}]`)) bad.push(`${file}: ${title}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('사이트 제목은 [사이트]로 시작하고 결함 태그가 없다', () => {
    expect(siteSpecs.map(spec => spec.file)).toEqual(['site/site.spec.ts'])
    expect(lumiSpecs.map(spec => spec.file).some(file => file.startsWith('site/'))).toBe(false)
    for (const { file, source } of siteSpecs) {
      const all = titles(source)
      expect(all.length, file).toBeGreaterThanOrEqual(2)
      expect(all.filter(title => !title.startsWith('[사이트] ')), file).toEqual([])
      expect(source, file).not.toMatch(/@LUMI-\d+/)
    }
  })

  it('결함 태그 집합 = SCENARIOS.md 7절 키 집합', () => {
    expect(scenarioKeys).toHaveLength(7)
    const tags = lumiSpecs.flatMap(({ source }) => [...source.matchAll(/tag:\s*\[([^\]]*)\]/g)]
      .flatMap(match => [...match[1]!.matchAll(/@(LUMI-\d+)/g)].map(tag => tag[1]!)))
    expect([...new Set(tags)].sort()).toEqual([...scenarioKeys].sort())
  })

  it('빌드 검사에는 결함 태그를 달지 않는다', () => {
    const build = lumiSpecs.find(spec => spec.file === 'build.spec.ts')!
    expect(build.source).not.toMatch(/@LUMI-\d+/)
  })
})
