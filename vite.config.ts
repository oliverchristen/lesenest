import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { headersFile } from './src/build/headers.ts'

// Writes dist/_headers (security headers, read by Cloudflare Pages) for the hosted build.
function securityHeaders(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'lesenest-security-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile(supabaseUrl) })
    },
  }
}

// `npm run build:single` produces one self-contained dist/index.html that opens by double-click.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single'
    ? [react(), viteSingleFile()]
    : [react(), securityHeaders(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],
  base: './',
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
