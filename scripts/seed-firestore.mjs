import console from 'node:console'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export function parseOptions(args) {
  if (!args.length || (args.length === 1 && args[0] === '--emulator')) {
    return { mode: 'emulator', projectId: 'demo-qa-portfolio' }
  }
  const flags = new Map()
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index]
    const value = args[index + 1]
    if (!['--project', '--token-env'].includes(flag) || !value || flags.has(flag)) {
      throw new Error('사용법: --emulator 또는 --project qa-portfolio-c0ccb --token-env ACCESS_TOKEN')
    }
    flags.set(flag, value)
  }
  if (flags.get('--project') !== 'qa-portfolio-c0ccb' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(flags.get('--token-env') ?? '')) {
    throw new Error('프로젝트 qa-portfolio-c0ccb와 토큰 환경 변수 이름을 지정해 주세요.')
  }
  return { mode: 'project', projectId: flags.get('--project'), tokenEnv: flags.get('--token-env') }
}

export function toFirestoreValue(value) {
  if (value === null) return { nullValue: null }
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } }
  if (typeof value === 'object') {
    return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, toFirestoreValue(entry)])) } }
  }
  throw new Error('시드 데이터에 지원하지 않는 값이 있습니다.')
}

export function buildCommitWrites(seedData, projectId) {
  return Object.entries(seedData).flatMap(([collection, documents]) =>
    Object.entries(documents).map(([id, data]) => ({
      update: {
        name: `projects/${projectId}/databases/(default)/documents/${collection}/${id}`,
        fields: toFirestoreValue(data).mapValue.fields,
      },
      // 재실행해도 같은 문서를 덮어쓰도록 고정 ID를 사용한다.
    })))
}

export async function seedFirestore(options, { env = process.env, fetchImpl = fetch, seedData } = {}) {
  const emulator = options.mode === 'emulator'
  const token = emulator ? 'owner' : env[options.tokenEnv]
  if (!token) throw new Error('토큰 환경 변수가 없습니다. 지정한 환경 변수를 설정해 주세요.')
  const source = seedData ?? JSON.parse(await readFile(new URL('../apps/qa-hub/src/data/seed.json', import.meta.url), 'utf8'))
  const writes = buildCommitWrites(source, options.projectId)

  if (emulator) {
    const authHost = env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'
    const response = await fetchImpl(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@qa-portfolio.dev', password: 'lumi-demo-2027', returnSecureToken: true }),
    })
    if (!response.ok) {
      const body = await response.json()
      if (body.error?.message !== 'EMAIL_EXISTS') throw new Error('Auth 에뮬레이터 데모 계정 생성에 실패했습니다.')
    }
  }

  const origin = emulator
    ? `http://${env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}`
    : 'https://firestore.googleapis.com'
  const response = await fetchImpl(`${origin}/v1/projects/${options.projectId}/databases/(default)/documents:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ writes }),
  })
  // 토큰이 되돌아올 수 있어 서버 오류 본문은 출력하지 않는다.
  if (!response.ok) throw new Error('Firestore 시드 쓰기에 실패했습니다.')
  return writes.length
}

export async function main(args = process.argv.slice(2), dependencies) {
  try {
    const count = await seedFirestore(parseOptions(args), dependencies)
    console.log(`시드 문서 ${count}개를 썼습니다.`)
  } catch {
    // 토큰이 포함될 수 있어 외부 오류 메시지는 출력하지 않는다.
    console.error('시드 적재에 실패했습니다. 실행 옵션, 토큰 환경 변수 또는 에뮬레이터 연결을 확인해 주세요.')
    process.exitCode = 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
