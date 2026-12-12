import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:single` produces one self-contained dist/index.html that opens by double-click.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react()],
  base: './',
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
