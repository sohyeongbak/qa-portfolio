import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [vue()],
  define: { __LUMI_RC__: mode === 'rc' },
  build: { outDir: mode === 'rc' ? 'dist-rc' : 'dist' },
}));
