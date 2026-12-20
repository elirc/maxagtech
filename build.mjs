// Builds the app into DIST_DIR (default ./dist). `--serve` then serves that folder locally.
//   DIST_DIR=../tmp/out node build.mjs     build somewhere else (relative to the current folder)
//   PORT=5174 node build.mjs --serve       serve on another port
import { build } from 'esbuild'
import { mkdir, cp, readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = process.argv.includes('--serve')
const root = dirname(fileURLToPath(import.meta.url))
const dist = process.env.DIST_DIR ? resolve(process.env.DIST_DIR) : join(root, 'dist')
// Sources are always read from the project folder, wherever the command was started.
process.chdir(root)
const out = (file) => join(dist, file)

const started = Date.now()
await mkdir(dist, { recursive: true })
await cp('public', dist, { recursive: true })
await build({
  absWorkingDir: root,
  entryPoints: ['src/main.tsx'],
  bundle: true,
  outfile: out('app.js'),
  format: 'esm',
  minify: true,
  external: ['/hills.webp'],
  loader: { '.woff2': 'file' },
  assetNames: '[name]',
  jsx: 'automatic',
  define: {
    'import.meta.env.VITE_WEATHER_ENDPOINT': JSON.stringify(process.env.WEATHER_ENDPOINT || ''),
    'process.env.NODE_ENV': '"production"',
  },
})
const files = await readdir(dist)
const html = await readFile('index.html', 'utf8')
await writeFile(
  out('index.html'),
  html
    .replace('/src/main.tsx', '/app.js')
    .replace(
      '</head>',
      '<link rel="stylesheet" href="/app.css"><link rel="manifest" href="/manifest.webmanifest"></head>',
    ),
)
const resources = [
  '/',
  ...files.filter((f) => !['sw.js', 'index.html', 'third-party.txt'].includes(f)).map((f) => '/' + f),
]
const hash = createHash('sha256')
for (const asset of resources) hash.update(await readFile(out(asset === '/' ? 'index.html' : asset.slice(1))))
const worker = await readFile('worker.js', 'utf8')
const version = hash.update(worker).digest('hex').slice(0, 16)
await writeFile(
  out('sw.js'),
  'const CACHE="farmwise-' + version + '", FILES=' + JSON.stringify(resources) + ';\n' + worker,
)
console.log('Built Farmwise ' + version + ' in ' + ((Date.now() - started) / 1000).toFixed(1) + 's → ' + dist)
if (dev) {
  const mime = {
    html: 'text/html',
    txt: 'text/plain; charset=utf-8',
    webmanifest: 'application/manifest+json',
    css: 'text/css',
    js: 'text/javascript',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    woff2: 'font/woff2',
    png: 'image/png',
  }
  const port = Number(process.env.PORT || 5173)
  createServer(async (req, res) => {
    try {
      const path = req.url.split('?')[0]
      // Extensionless paths are app pages (like the service worker, serve the app shell).
      const filename = path === '/' || !/\.[a-z0-9]+$/i.test(path) ? 'index.html' : path.slice(1)
      if (!/^[a-z0-9_.-]+$/i.test(filename) || !mime[filename.split('.').pop()]) throw Error()
      const body = await readFile(out(filename))
      res.writeHead(200, {
        'Content-Type': mime[filename.split('.').pop()],
        'Cache-Control': 'no-cache',
      })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
}
