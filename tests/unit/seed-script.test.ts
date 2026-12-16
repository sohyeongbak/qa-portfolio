import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

// jsdom의 URL 스킴 차이를 피하려고 저장소 루트를 기준으로 삼는다.
const root = process.cwd()
const scriptPath = resolve(root, 'scripts/seed-firestore.mjs')

interface FakeResponse { ok: boolean; status: number; json: () => Promise<unknown> }
interface SeedModule {
  parseOptions: (args: string[]) => { mode: string; projectId: string; tokenEnv?: string }
  seedFirestore: (
    options: { mode: string; projectId: string; tokenEnv?: string },
    dependencies: { env: Record<string, string>; fetchImpl: (url: string, init: RequestInit) => Promise<FakeResponse> },
  ) => Promise<number>
  main: (
    args: string[],
    dependencies: { env: Record<string, string>; fetchImpl: (url: string, init: RequestInit) => Promise<FakeResponse> },
  ) => Promise<void>
}

const mod = await import(/* @vite-ignore */ pathToFileURL(scriptPath).href) as SeedModule

const TOKEN = 'ya29.SECRET-TOKEN-VALUE-1234'
const PROJECT_ARGS = ['--project', 'qa-portfolio-c0ccb', '--token-env', 'ACCESS_TOKEN']

function recordingFetch(response: FakeResponse) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetchImpl = (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return Promise.resolve(response)
  }
  return { calls, fetchImpl }
}

function captureOutput() {
  const chunks: string[] = []
  const write = (chunk: unknown) => { chunks.push(String(chunk)); return true }
  vi.spyOn(process.stdout, 'write').mockImplementation(write)
  vi.spyOn(process.stderr, 'write').mockImplementation(write)
  return chunks
}

afterEach(() => {
  vi.restoreAllMocks()
  process.exitCode = undefined
})

describe('seed-firestore.mjs --project 모드', () => {
  it('프로젝트 모드의 토큰 보호와 문서 경로를 확인한다', async () => {
    const env = { ...process.env }
    delete env.ACCESS_TOKEN
    const run = spawnSync(process.execPath, [scriptPath, ...PROJECT_ARGS], { cwd: root, env, encoding: 'utf8' })
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(/[가-힣]/)

    const missing = recordingFetch({ ok: true, status: 200, json: () => Promise.resolve({}) })
    const missingOutput = captureOutput()
    await mod.main(PROJECT_ARGS, { env: {}, fetchImpl: missing.fetchImpl })
    expect(process.exitCode).toBe(1)
    expect(missing.calls).toEqual([])
    expect(missingOutput.join('')).toMatch(/[가-힣]/)
    vi.restoreAllMocks()
    process.exitCode = undefined

    const ok = recordingFetch({ ok: true, status: 200, json: () => Promise.resolve({}) })
    const count = await mod.seedFirestore(mod.parseOptions(PROJECT_ARGS), { env: { ACCESS_TOKEN: TOKEN }, fetchImpl: ok.fetchImpl })
    expect(ok.calls).toHaveLength(1)
    const [call] = ok.calls
    expect(call!.url).toBe('https://firestore.googleapis.com/v1/projects/qa-portfolio-c0ccb/databases/(default)/documents:commit')
    expect((call!.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`)
    const body = JSON.parse(String(call!.init.body)) as { writes: { update: { name: string }; updateMask?: unknown; currentDocument?: unknown }[] }
    expect(body.writes).toHaveLength(count)
    expect(count).toBeGreaterThan(0)
    for (const write of body.writes) {
      expect(write.update.name.startsWith('projects/qa-portfolio-c0ccb/databases/(default)/documents/'), write.update.name).toBe(true)
      expect(write).not.toHaveProperty('currentDocument')
      expect(write).not.toHaveProperty('updateMask')
    }
    expect(String(call!.init.body)).not.toContain(TOKEN)

    const failing = recordingFetch({ ok: false, status: 401, json: () => Promise.resolve({ error: { message: `bad token ${TOKEN}` } }) })
    const failOutput = captureOutput()
    await mod.main(PROJECT_ARGS, { env: { ACCESS_TOKEN: TOKEN }, fetchImpl: failing.fetchImpl })
    expect(process.exitCode).toBe(1)
    expect(failing.calls).toHaveLength(1)
    expect(failOutput.join('')).toMatch(/[가-힣]/)
    expect(failOutput.join('')).not.toContain(TOKEN)

    process.exitCode = undefined
    const successOutput = captureOutput()
    await mod.main(PROJECT_ARGS, { env: { ACCESS_TOKEN: TOKEN }, fetchImpl: ok.fetchImpl })
    expect(process.exitCode).toBeUndefined()
    expect(successOutput.join('')).not.toContain(TOKEN)

    expect(run.stdout + run.stderr).not.toContain(TOKEN)
  })
})
