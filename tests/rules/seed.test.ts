import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { toFirestoreDocs } from '../../apps/qa-hub/src/data/seed'

// 규칙 테스트와 DB를 공유하므로 시드 문서 ID만 센다.
const root = process.cwd()
const script = resolve(root, 'scripts/seed-firestore.mjs')
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'
const PROJECT = 'demo-qa-portfolio'
const DEMO_EMAIL = 'demo@qa-portfolio.dev'
const DEMO_PASSWORD = 'lumi-demo-2027'

let env: RulesTestEnvironment

function runSeed() {
  const result = spawnSync(process.execPath, [script, '--emulator'], { cwd: root, env: process.env, encoding: 'utf8' })
  expect(result.status, `${result.stdout}${result.stderr}`).toBe(0)
  return result.stdout
}

async function existingSeedDocs() {
  const paths = toFirestoreDocs().map(doc => doc.path)
  const found: Record<string, unknown> = {}
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    for (const path of paths) {
      const snapshot = await db.doc(path).get()
      if (snapshot.exists) found[path] = snapshot.data()
    }
  })
  return found
}

async function demoAccounts() {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({}),
  })
  expect(response.ok).toBe(true)
  const body = await response.json() as { userInfo?: { email?: string }[] }
  return (body.userInfo ?? []).filter(user => user.email === DEMO_EMAIL)
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(resolve(root, 'firestore.rules'), 'utf8') },
  })
})

afterAll(async () => {
  await env.cleanup()
})

describe('시드 스크립트(에뮬레이터)', () => {
  it('시드를 두 번 실행해도 문서와 데모 계정 수가 같다', async () => {
    const expected = toFirestoreDocs().length
    expect(expected).toBeGreaterThan(0)

    const firstOutput = runSeed()
    expect(firstOutput).toContain(String(expected))
    const first = await existingSeedDocs()
    expect(Object.keys(first)).toHaveLength(expected)
    expect(await demoAccounts()).toHaveLength(1)

    const secondOutput = runSeed()
    expect(secondOutput).toContain(String(expected))
    const second = await existingSeedDocs()
    expect(Object.keys(second)).toHaveLength(Object.keys(first).length)
    expect(second).toEqual(first)
    expect(await demoAccounts()).toHaveLength(1)

    const signIn = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD, returnSecureToken: true }),
    })
    expect(signIn.ok).toBe(true)
  })
})
