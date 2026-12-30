// Serves the harness bundle, browser/ as is, and the built dist/pdf-assets/ at
// /pdf-assets/ on one port, and the built site/ on the next, every response
// under the CSP callers set. Files answer byte
// ranges, as a caller's file store does.
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import process from 'node:process'
import { build } from 'esbuild'

const types = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
}

// Production React answers `/`, minified: every `goto` parses the whole bundle,
// and minified that is a third of the work. `/dev/` answers the same page over
// development React, which runs effects twice under StrictMode as a consumer's
// development build does and production React never does; `dialog-edge.spec.ts`'s
// StrictMode spec opens it.
const bundleOf = async (outdir, nodeEnv) =>
  (
    await build({
      entryPoints: [join(import.meta.dirname, 'harness.ts')],
      bundle: true,
      splitting: true,
      format: 'esm',
      outdir,
      write: false,
      define: { 'process.env.NODE_ENV': JSON.stringify(nodeEnv) },
      logLevel: 'error',
      minify: nodeEnv === 'production',
      // scripts/browser-measure.mjs maps the coverage it records through these.
      sourcemap: process.env.MEASURE_DIR ? 'linked' : false,
    })
  ).outputFiles.map((file) => [file.path, file.contents])
const indexHtml = readFileSync(join(import.meta.dirname, 'index.html'), 'utf8')
const [production, development] = await Promise.all([
  bundleOf('/', 'production'),
  bundleOf('/dev', 'development'),
])
const bundle = new Map([
  ...production,
  ...development,
  ['/dev/index.html', indexHtml.replace(/"\/harness\./g, '"/dev/harness.')],
])

const serve = (port, fileFor, bundle = new Map()) =>
  createServer((req, res) => {
    const path = normalize(
      req.url.replace(/\?.*/, '').replace(/\/$/, '/index.html'),
    )
    res.setHeader(
      'Content-Security-Policy',
      "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'",
    )
    res.setHeader(
      'Content-Type',
      types[extname(path)] ?? 'application/octet-stream',
    )
    if (bundle.has(path)) return res.end(bundle.get(path))
    const file = fileFor(path)
    let stats
    try {
      stats = statSync(file)
    } catch (error) {
      if (error.code !== 'ENOENT') {
        process.stderr.write(`${error.stack}\n`)
        res.statusCode = 500
        return res.end()
      }
    }
    if (!stats?.isFile()) {
      res.statusCode = 404
      return res.end()
    }
    const { size } = stats
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
    const start = range ? Number(range[1]) : 0
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    if (range) {
      res.statusCode = 206
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
    }
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Content-Length', end - start + 1)
    createReadStream(file, { start, end }).pipe(res)
  }).listen(port, 'localhost')

// The faces `withRealBold` loads, answered on every port a spec may measure on.
const faceFor = (path) =>
  path === '/steady.css'
    ? join(import.meta.dirname, 'steady.css')
    : path.startsWith('/inter/')
      ? join(
          import.meta.dirname,
          '../packages/library-ui/node_modules/@fontsource/inter/files',
          path.slice('/inter/'.length),
        )
      : undefined

const port = Number(process.argv[2])
serve(
  port,
  (path) =>
    faceFor(path) ??
    (path.startsWith('/pdf-assets/')
      ? join(import.meta.dirname, '../packages/library-ui/dist', path)
      : join(import.meta.dirname, path)),
  bundle,
)
serve(
  port + 1,
  (path) => faceFor(path) ?? join(import.meta.dirname, 'site/dist', path),
)
