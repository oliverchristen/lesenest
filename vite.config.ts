import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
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

const require = createRequire(import.meta.url)
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`))

/** The cover recognition's engine and language data, served from our own origin instead of a CDN. */
function ocrFiles(): Record<string, string> {
  const files: Record<string, string> = {
    'ocr/worker.min.js': join(packageDir('tesseract.js'), 'dist/worker.min.js'),
  }
  for (const variant of ['', 'simd-', 'relaxedsimd-']) {
    files[`ocr/core/tesseract-core-${variant}lstm.wasm.js`] = join(packageDir('tesseract.js-core'), `tesseract-core-${variant}lstm.wasm.js`)
  }
  for (const lang of ['eng', 'deu', 'fra', 'ita']) {
    files[`ocr/lang/${lang}.traineddata.gz`] = join(packageDir(`@tesseract.js-data/${lang}`), `4.0.0_best_int/${lang}.traineddata.gz`)
  }
  return files
}

function ocrAssets(): Plugin {
  const files = ocrFiles()
  return {
    name: 'lesenest-ocr-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0].replace(/^\//, '') ?? ''
        if (!(path in files)) return next()
        res.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        res.end(readFileSync(files[path]))
      })
    },
    generateBundle() {
      for (const [fileName, from] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source: readFileSync(from) })
    },
  }
}

// `npm run build:single` produces one self-contained dist/index.html that opens by double-click.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single'
    ? [react(), viteSingleFile()]
    : [react(), ocrAssets(), securityHeaders(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],
  base: './',
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
