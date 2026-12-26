// Writes one index.html per route, 404.html and version.json, and adds the content security policy.
import { execSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ALL_ROUTES } from '../src/routes.ts'
const csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'"
const html = readFileSync('dist/index.html', 'utf8').replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp}" />`)
const page = (t) => html.replace(/<title>.*?<\/title>/, `<title>${t}</title>`)
for (const [p, t] of ALL_ROUTES) { mkdirSync(`dist${p}`, { recursive: true }); writeFileSync(`dist${p === '/' ? '' : p}/index.html`, page(p === '/' ? t : `${t} | FirstPass`)) }
writeFileSync('dist/404.html', page('Page not found | FirstPass'))
copyFileSync('data/schema.sql', 'dist/data/schema.sql')
let commit = process.env.GITHUB_SHA
if (!commit) try { commit = execSync('git rev-parse HEAD').toString().trim() } catch { commit = 'unknown' }
writeFileSync('dist/version.json', JSON.stringify({ commit, builtAt: new Date().toISOString() }) + '\n')
console.log(`Wrote ${ALL_ROUTES.length} routes, 404.html and version.json for ${commit.slice(0, 7)}`)
