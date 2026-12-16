import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const root = process.cwd()
const SELF = 'tests/unit/repo-hygiene.test.ts'

// 검사 대상 이름이 이 파일에 평문으로 남지 않도록 인코딩한다.
const FORBIDDEN_B64 = ['c2t0ZWxlY29t', 'U0vthZTroIjsvaQ=', '7JeQ7J2064u3', 'czEyd29ya3M=', 'dGVzdGVuY2E=']
const forbidden = FORBIDDEN_B64.map(value => Buffer.from(value, 'base64').toString('utf8'))

const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean)
const scanned = tracked.filter(file => file !== SELF)

function readText(file: string): string | null {
  const path = join(root, file)
  if (!existsSync(path)) return null
  const buffer = readFileSync(path)
  return buffer.includes(0) ? null : buffer.toString('utf8')
}

describe('저장소 위생', () => {
  it('git ls-files 결과를 읽었다', () => {
    expect(tracked.length).toBeGreaterThan(0)
    expect(forbidden.every(name => name.length > 0)).toBe(true)
  })

  it('추적 파일의 이름과 내용에 금지 이름이 없다(대소문자 무시)', () => {
    const hits: string[] = []
    for (const file of scanned) {
      const lowerName = file.toLowerCase()
      const text = readText(file)?.toLowerCase() ?? ''
      for (const name of forbidden) {
        if (lowerName.includes(name) || text.includes(name)) hits.push(`${file}`)
      }
    }
    expect(hits).toEqual([])
  })

  it('xoxb- 토큰 패턴이 추적 파일에 없다', () => {
    const hits = scanned.filter(file => /xoxb-[0-9A-Za-z-]{10,}/.test(readText(file) ?? ''))
    expect(hits).toEqual([])
  })

  it('추적 파일에 서비스 계정·비공개 키 패턴이 없다', () => {
    const hits = (pattern: RegExp) => scanned.filter(file => pattern.test(readText(file) ?? ''))
    expect(hits(/"type"\s*:\s*"service_account"/)).toEqual([])
    expect(hits(/"private_key(_id)?"\s*:/)).toEqual([])
    expect(hits(/-----BEGIN [A-Z ]*PRIVATE KEY-----/)).toEqual([])
  })

  it('.env 파일이 추적되지 않는다', () => {
    expect(tracked.filter(file => /(^|\/)\.env($|\.)/.test(file))).toEqual([])
  })

  it('서비스 계정 파일이 추적되지 않는다', () => {
    expect(tracked.filter(file => /serviceaccount/i.test(file))).toEqual([])
  })

  it('*.lock 파일이 추적되지 않는다', () => {
    expect(tracked.filter(file => file.endsWith('.lock'))).toEqual([])
  })
})
