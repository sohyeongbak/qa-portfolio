import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { RC_DEFECT_KEYS } from '../../apps/lumi/src/core/defects/rc'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const appRoot = resolve(process.cwd(), 'apps/lumi')

function jsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return jsFiles(path)
    return path.endsWith('.js') ? [path] : []
  })
}

describe('stable / rc 번들 분리', () => {
  let workDir = ''
  let stableJs = ''
  let rcJs = ''

  async function bundle(mode: 'production' | 'rc', outDir: string): Promise<string> {
    await build({
      root: appRoot,
      configFile: join(appRoot, 'vite.config.ts'),
      mode,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, write: true },
    })
    const files = jsFiles(outDir)
    expect(files.length).toBeGreaterThan(0)
    return files.map(file => readFileSync(file, 'utf8')).join('\n')
  }

  beforeAll(async () => {
    workDir = mkdtempSync(join(tmpdir(), 'lumi-bundle-'))
    const previousEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      stableJs = await bundle('production', join(workDir, 'stable'))
      rcJs = await bundle('rc', join(workDir, 'rc'))
    } finally {
      if (previousEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = previousEnv
    }
  }, 180_000)

  afterAll(() => {
    if (workDir) rmSync(workDir, { recursive: true, force: true })
  })

  it('stable JS에는 결함 키 문자열이 하나도 없다', () => {
    expect(stableJs.length).toBeGreaterThan(0)
    for (const key of RC_DEFECT_KEYS) expect(stableJs, key).not.toContain(key)
  })

  it('rc JS에는 결함 키 7개가 모두 있다', () => {
    expect(RC_DEFECT_KEYS).toHaveLength(7)
    for (const key of RC_DEFECT_KEYS) expect(rcJs, key).toContain(key)
  })
})
