import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

// 시드 테스트와 DB를 공유하므로 겹치지 않는 문서 ID를 사용한다.
const COLLECTIONS = ['sprints', 'requirements', 'checks', 'testCases', 'defects', 'specs', 'riskAreas'] as const
const UNLISTED = ['users', 'runs'] as const
const PROBE = 'rules-probe'
const NEW_DOC = 'rules-new'

let env: RulesTestEnvironment

async function seedProbes(paths: string[]) {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    for (const path of paths) await db.doc(path).set({ marker: 'before' })
  })
}

async function removeDocs(paths: string[]) {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    for (const path of paths) await db.doc(path).delete()
  })
}

const probePaths = [...COLLECTIONS, ...UNLISTED].map(name => `${name}/${PROBE}`)
const extraPaths = [...COLLECTIONS, ...UNLISTED].map(name => `${name}/${NEW_DOC}`)
const nestedPath = `sprints/${PROBE}/notes/n1`

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-qa-portfolio',
    firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
  })
})

afterAll(async () => {
  await removeDocs([...probePaths, ...extraPaths, nestedPath])
  await env.cleanup()
})

beforeEach(async () => {
  await removeDocs([...extraPaths, nestedPath])
  await seedProbes([...probePaths, nestedPath])
})

describe('Firestore 보안 규칙', () => {
  it('로그인하지 않은 사용자는 7개 컬렉션 모두 읽기 거부', async () => {
    const db = env.unauthenticatedContext().firestore()
    for (const name of COLLECTIONS) {
      await assertFails(db.collection(name).doc(PROBE).get())
      await assertFails(db.collection(name).get())
    }
  })

  it('로그인한 데모 사용자는 7개 컬렉션 문서 읽기·목록 조회 허용', async () => {
    const db = env.authenticatedContext('demo-user', { email: 'demo@qa-portfolio.dev' }).firestore()
    for (const name of COLLECTIONS) {
      const snapshot = await assertSucceeds(db.collection(name).doc(PROBE).get())
      expect(snapshot.exists, `${name} 문서`).toBe(true)
      const list = await assertSucceeds(db.collection(name).get())
      expect(list.docs.map(doc => doc.id), `${name} 목록`).toContain(PROBE)
    }
  })

  it('로그인한 데모 사용자의 생성·수정·삭제는 7개 컬렉션 모두 거부', async () => {
    const db = env.authenticatedContext('demo-user', { email: 'demo@qa-portfolio.dev' }).firestore()
    for (const name of COLLECTIONS) {
      await assertFails(db.collection(name).doc(NEW_DOC).set({ marker: 'created' }))
      await assertFails(db.collection(name).add({ marker: 'added' }))
      await assertFails(db.collection(name).doc(PROBE).update({ marker: 'after' }))
      await assertFails(db.collection(name).doc(PROBE).set({ marker: 'overwritten' }))
      await assertFails(db.collection(name).doc(PROBE).delete())
    }
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      for (const name of COLLECTIONS) {
        const probe = await db.collection(name).doc(PROBE).get()
        expect(probe.data(), `${name} 기존 문서`).toEqual({ marker: 'before' })
        expect((await db.collection(name).doc(NEW_DOC).get()).exists, `${name} 새 문서`).toBe(false)
      }
    })
  })

  it('목록에 없는 컬렉션(예: users, runs)은 로그인해도 읽기·쓰기 거부', async () => {
    const db = env.authenticatedContext('demo-user', { email: 'demo@qa-portfolio.dev' }).firestore()
    for (const name of UNLISTED) {
      await assertFails(db.collection(name).doc(PROBE).get())
      await assertFails(db.collection(name).get())
      await assertFails(db.collection(name).doc(NEW_DOC).set({ marker: 'created' }))
      await assertFails(db.collection(name).doc(PROBE).update({ marker: 'after' }))
      await assertFails(db.collection(name).doc(PROBE).delete())
    }
    await assertFails(db.doc(nestedPath).get())
    await assertFails(db.collection(`sprints/${PROBE}/notes`).get())
    await assertFails(db.doc(nestedPath).set({ marker: 'created' }))
  })
})
