import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const script = resolve(process.cwd(), 'scripts/scan-site.mjs')

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function site(files: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'scan-site-'))
  dirs.push(dir)
  mkdirSync(join(dir, 'assets/nested'), { recursive: true })
  writeFileSync(join(dir, 'index.html'), '<html>깨끗한 페이지</html>')
  writeFileSync(join(dir, 'assets/app.js'), 'console.log("hello")')
  for (const [file, content] of Object.entries(files)) writeFileSync(join(dir, file), content)
  return dir
}

function scan(dir: string) {
  const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

// 검사에 걸릴 비밀값 패턴이 파일에 남지 않도록 실행할 때 조립한다.
const SECRETS = [
  { file: 'assets/nested/bundle.map', value: `xo${'xb'}-1234567890-abcdefghijkl`, name: 'Slack 토큰' },
  { file: 'notes.txt', value: `-----BEGIN RSA ${'PRIVATE'} KEY-----`, name: '비공개 키' },
  { file: 'assets/config.dat', value: `{"type": "${'service'}_account", "project_id": "x"}`, name: '서비스 계정' },
]

describe('scan-site.mjs', () => {
  it('깨끗한 폴더는 종료 0', () => {
    const { status, output } = scan(site())
    expect(status).toBe(0)
    expect(output).toBe('')
  })

  for (const { file, value, name } of SECRETS) {
    it(`${name} 탐지 시 경로와 패턴만 출력하고 종료 1`, () => {
      const dir = site({ [file]: `before\n${value}\nafter` })
      const { status, output } = scan(dir)
      expect(status).toBe(1)
      expect(output).toContain(join(dir, file))
      expect(output).toContain(name)
      expect(output).not.toContain(value)
      expect(output).not.toContain('1234567890-abcdefghijkl')
      expect(output).not.toContain('service_account')
    })
  }

  it('UTF-16으로 저장된 파일 속 비밀값도 찾는다', () => {
    const dir = site()
    writeFileSync(join(dir, 'assets/wide.txt'), Buffer.concat([
      Buffer.from([0xff, 0xfe]), Buffer.from(SECRETS[0]!.value, 'utf16le'),
    ]))
    const { status, output } = scan(dir)
    expect(status).toBe(1)
    expect(output).toContain('Slack 토큰')
  })

  it('디렉터리 인자가 없으면 종료 1', () => {
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8' })
    expect(result.status).toBe(1)
  })
})
