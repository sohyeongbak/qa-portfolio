import console from 'node:console'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, isAbsolute, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.zip': 'application/zip', '.wasm': 'application/wasm',
}

function inside(root, file) {
  const path = relative(root, file)
  return path !== '..' && !path.startsWith('../') && !isAbsolute(path)
}

// 상위 경로 접근을 막기 위해 URL 정규화 전에 검사한다.
export async function resolveStaticPath(root, requestUrl) {
  let pathname
  try {
    pathname = decodeURIComponent(requestUrl.split('?')[0])
  } catch {
    return null
  }
  if (!pathname.startsWith('/') || pathname.includes('\\') || pathname.includes('\0')
    || pathname.split('/').includes('..')) return null
  const base = await realpath(root)
  let file = await realpath(resolve(base, `.${pathname}`))
  if (!inside(base, file)) return null
  if ((await stat(file)).isDirectory()) file = await realpath(join(file, 'index.html'))
  if (!inside(base, file) || !(await stat(file)).isFile()) return null
  return file
}

export function createStaticServer(root) {
  return createServer(async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }
    try {
      const file = await resolveStaticPath(root, request.url || '/')
      if (!file) {
        response.writeHead(403).end('접근할 수 없습니다.')
        return
      }
      const info = await stat(file)
      response.writeHead(200, {
        'Content-Type': CONTENT_TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': info.size,
        'X-Content-Type-Options': 'nosniff',
      })
      if (request.method === 'HEAD') response.end()
      else createReadStream(file).on('error', () => response.destroy()).pipe(response)
    } catch (error) {
      response.writeHead(['ENOENT', 'ENOTDIR'].includes(error.code) ? 404 : 500).end('파일을 열 수 없습니다.')
    }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2]
  const port = Number(process.argv[3])
  if (!directory || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('사용법: node scripts/serve-static.mjs <디렉터리> <포트>')
    process.exitCode = 1
  } else {
    const server = createStaticServer(resolve(directory))
    server.on('error', () => {
      console.error('정적 서버를 시작하지 못했습니다.')
      process.exitCode = 1
    })
    server.listen(port, '127.0.0.1', () => console.log(`정적 서버: http://127.0.0.1:${port}`))
  }
}
