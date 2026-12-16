import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

const components = [
  'tests/unit/app.test.ts',
  ...['unit', 'api'].flatMap(group => [
    `tests/${group}/components/**/*.test.ts`,
    `tests/${group}/**/*.component.test.ts`,
    `tests/${group}/**/*.vue.test.ts`,
  ]),
]
const include = ['tests/unit/**/*.test.ts', 'tests/api/**/*.test.ts']

export default defineConfig({
  plugins: [vue()],
  define: { __LUMI_RC__: false },
  test: {
    environment: 'node',
    projects: [
      { extends: true, test: { name: 'node', environment: 'node', include, exclude: components } },
      { extends: true, test: { name: 'vue', environment: 'jsdom', include: components } },
      { extends: true, test: { name: 'rules', environment: 'node', include: ['tests/rules/**/*.test.ts'] } },
    ],
  },
})
