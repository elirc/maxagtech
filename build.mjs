import { build } from 'esbuild'
import { mkdir, cp, readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'

const dev = process.argv.includes('--serve')
await mkdir('dist', { recursive: true })
await cp('public', 'dist', { recursive: true })
await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  outfile: 'dist/app.js',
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
const files = await readdir('dist')
const html = await readFile('index.html', 'utf8')
await writeFile(
  'dist/index.html',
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
for (const asset of resources)
  hash.update(await readFile(asset === '/' ? 'dist/index.html' : 'dist' + asset))
const worker = await readFile('worker.js', 'utf8')
const version = hash.update(worker).digest('hex').slice(0, 16)
await writeFile(
  'dist/sw.js',
  'const CACHE="farmwise-' + version + '", FILES=' + JSON.stringify(resources) + ';\n' + worker,
)
console.log('Built Farmwise ' + version)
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
      const filename = path === '/' ? 'index.html' : path.slice(1)
      if (!/^[a-z0-9_.-]+$/i.test(filename) || !mime[filename.split('.').pop()]) throw Error()
      const body = await readFile('dist/' + filename)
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
