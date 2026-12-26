// Small static server that behaves like GitHub Pages: folders serve index.html, unknown paths serve 404.html with status 404.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }
export const serve = (port = 4173) => new Promise((ok) => { const s = createServer((q, r) => {
  let f = join('dist', normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)))
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
  const hit = f.startsWith('dist') && existsSync(f)
  r.writeHead(hit ? 200 : 404, { 'content-type': T[extname(hit ? f : 'x.html')] ?? 'application/octet-stream' }); r.end(readFileSync(hit ? f : 'dist/404.html'))
}).listen(port, '127.0.0.1', () => ok(s)) })
if (process.argv[1]?.endsWith('serve.mjs')) { await serve(); console.log('http://127.0.0.1:4173') }
