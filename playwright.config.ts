import { defineConfig } from '@playwright/test'
import process from 'node:process'

const selectedProjects = process.argv.flatMap((argument, index) =>
  argument.startsWith('--project=') ? [argument.slice('--project='.length)]
    : argument === '--project' ? [process.argv[index + 1]] : [])
const hubOnly = process.env.QA_HUB_E2E === '1' || (selectedProjects.length === 1 && selectedProjects[0] === 'hub')
const includeHub = !selectedProjects.length || selectedProjects.includes('hub')
const siteOnly = selectedProjects.length === 1 && selectedProjects[0] === 'site'
const includeSite = !selectedProjects.length || selectedProjects.includes('site')

const siteServer = {
  command: 'node scripts/serve-static.mjs _site 4176',
  url: 'http://127.0.0.1:4176',
  reuseExistingServer: false,
}

const hubServer = {
  command: 'npm exec --workspace=qa-hub -- vite preview --outDir dist --host 127.0.0.1 --port 4175 --strictPort',
  url: 'http://127.0.0.1:4175',
  reuseExistingServer: false,
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json']],
  use: {
    browserName: 'chromium',
    timezoneId: 'Asia/Seoul',
    locale: 'ko-KR',
  },
  projects: [
    { name: 'stable', outputDir: 'test-results/stable', testIgnore: ['**/hub/**', '**/site/**'], use: { baseURL: 'http://127.0.0.1:4173' } },
    { name: 'rc', outputDir: 'test-results/rc', testIgnore: ['**/hub/**', '**/site/**'], use: { baseURL: 'http://127.0.0.1:4174' } },
    { name: 'hub', outputDir: 'test-results/hub', testMatch: '**/hub/**', testIgnore: '**/site/**', use: { baseURL: 'http://127.0.0.1:4175' } },
    { name: 'site', outputDir: 'test-results/site', testMatch: '**/site/**', use: { baseURL: 'http://127.0.0.1:4176' } },
  ],
  webServer: siteOnly ? [siteServer] : hubOnly ? [hubServer, ...(includeSite ? [siteServer] : [])] : [
    {
      command: 'npm exec --workspace=lumi -- vite preview --outDir dist --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm exec --workspace=lumi -- vite preview --mode rc --outDir dist-rc --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: !process.env.CI,
    },
    ...(includeHub ? [hubServer] : []),
    ...(includeSite ? [siteServer] : []),
  ],
})
