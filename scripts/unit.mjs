// Runs the unit tests, AI evaluation and red team, then writes the true results to public/test-results.json.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
mkdirSync('.tmp', { recursive: true })
for (const f of ['unit', 'eval', 'redteam']) rmSync(`.tmp/${f}.json`, { force: true })
const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--dir', 'tests', '--reporter=default', '--reporter=json', '--outputFile.json=.tmp/unit.json'], { stdio: 'inherit' })
const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null)
const out = read('public/test-results.json') ?? {}
const u = read('.tmp/unit.json')
out.unit = u ? { ranAt: new Date().toISOString(), passed: u.numPassedTests, failed: u.numFailedTests, total: u.numTotalTests, tests: u.testResults.flatMap((t) => t.assertionResults.map((a) => ({ name: a.fullName, status: a.status }))) } : null
out.eval = read('.tmp/eval.json')
out.redteam = read('.tmp/redteam.json')
writeFileSync('public/test-results.json', JSON.stringify(out, null, 1) + '\n')
process.exit(r.status ?? 1)
