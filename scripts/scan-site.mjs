import console from 'node:console'
import { readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const SECRET_PATTERNS = [
  { name: 'Slack 토큰', pattern: /xox[abprs]-[0-9A-Za-z-]{10,}/ },
  { name: 'Slack 토큰 환경 변수', pattern: /SLACK_BOT_TOKEN=/ },
  { name: '비공개 키', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: '서비스 계정', pattern: /"type"\s*:\s*"service_account"/ },
]

export function findSecretPatterns(text) {
  return SECRET_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name)
}

export function decodeSiteText(bytes) {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
  const content = new TextDecoder(encoding).decode(bytes)
  return content.includes('\0') ? null : content
}

export async function scanSite(directory) {
  const findings = []
  async function visit(path) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const file = join(path, entry.name)
      if (entry.isDirectory()) {
        await visit(file)
      } else if (entry.isFile()) {
        const content = decodeSiteText(await readFile(file))
        if (content === null) continue
        for (const pattern of findSecretPatterns(content)) findings.push({ path: file, pattern })
      }
    }
  }
  await visit(directory)
  return findings
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (!process.argv[2]) throw new Error('디렉터리가 필요합니다.')
    const findings = await scanSite(process.argv[2])
    for (const finding of findings) console.error(`${finding.path}: ${finding.pattern}`)
    if (findings.length) process.exitCode = 1
  } catch {
    console.error('사이트 검사 실패: 디렉터리를 확인해 주세요.')
    process.exitCode = 1
  }
}
