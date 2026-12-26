import { useState } from 'react'
import { Link } from 'react-router'
import { CASES, DOCTORS } from '../data/cases'
import { CODES, planOf } from '../data/policies'
import { RULE_KEY, RULES } from '../data/rules'
import { verifyChain } from '../engine/audit'
import { fmtDate, fmtStamp } from '../engine/dates'
import { decisionDeadline } from '../engine/deadline'
import { baseModel, evaluate } from '../engine/reader'
import { ACTIONS, can, ROLE_NAME } from '../engine/roles'
import type { AiLevel, AuditRow } from '../engine/types'
import { ALL_ROUTES } from '../routes'
import { act, queue, runCase, useStore } from '../store'
import { Badge, Bars, Card, cx, Empty, Loading, Note, Page, useJson, type TestResults } from '../ui/kit'
import { QueueTable } from './work'

const AI: [AiLevel, string, string][] = [['suggest', 'Suggest only', 'The reader suggests labels. A person confirms by signing. This is the default.'], ['auto', 'Auto-label lines', 'Labels above the limit are accepted. A doctor still signs.'], ['off', 'AI off', 'People choose every label by hand. Rules, dates and letters still work.']]
function AiLevelCard() {
  const s = useStore((x) => x)
  return <Card title="AI level"><fieldset><legend className="sr-only">AI level</legend>{AI.map(([k, n, d]) => <label key={k} className={cx('mb-2 flex min-h-11 items-start gap-3 rounded-lg border p-3', s.ai === k ? 'border-teal bg-mist' : 'border-line')}><input type="radio" className="mt-1 size-5" name="ai" checked={s.ai === k} onChange={() => act.ai(k)} /><span><b>{n}</b><span className="block text-soft">{d}</span></span></label>)}</fieldset>
    <label className="block"><span className="font-semibold">Confidence limit: {Math.round(s.limit * 100)}%</span><input type="range" className="h-11 w-full accent-[#0F4C5C]" min={50} max={95} step={5} value={Math.round(s.limit * 100)} onChange={(e) => act.limit(+e.target.value / 100)} /></label><p className="text-soft">A line below this limit says "Needs review" and cannot meet a rule until a person confirms it.</p></Card>
}
export function AdminHome() {
  const s = useStore((x) => x); const review = CASES.flatMap((c) => runCase(s, c.id).lines.filter((l) => l.needs_review && !l.part2).map((l) => ({ c, l })))
  return <Page title="Admin" lead="Decide which rules apply and how much the AI may do. Every change here is written to the audit log.">
    <div className="flex flex-wrap gap-2"><Link className="btn-p" to="/admin/rules">Rule changes{s.ruleDecision === 'pending' && ' (1 waiting)'}</Link><Link className="btn" to="/admin/ai">AI scores</Link><Link className="btn" to="/admin/users">Users and roles</Link><Link className="btn" to="/audit">Audit</Link></div>
    <div className="grid items-start gap-5 lg:grid-cols-2"><AiLevelCard />
      <Card title="Agents"><ul>{['Reader', 'Gap Finder', 'Writer'].map((a) => { const off = s.agentsOff.includes(a); return <li key={a} className="flex items-center justify-between gap-3 border-b border-line py-2"><span><b>{a}</b> <Badge tone={off ? 'warn' : 'ok'}>{off ? 'Off' : 'On'}</Badge></span><button className="btn" onClick={() => act.agent(a)}>Turn {off ? 'on' : 'off'}<span className="sr-only"> {a}</span></button></li> })}{['Criteria Clerk', 'Deadline Keeper', 'Guard'].map((a) => <li key={a} className="flex min-h-14 items-center gap-2 border-b border-line py-2"><b>{a}</b> <Badge tone="info">Always on</Badge></li>)}</ul></Card></div>
    <Card title={`Review queue (${review.length} lines)`}>{review.length ? <ul className="divide-y divide-line">{review.slice(0, 12).map(({ c, l }) => <li key={c.id + l.line_no} className="py-2"><Link className="tlink font-bold" to={`/app/cases/${c.id}`}>{c.id} L{l.line_no}</Link> {l.text} <span className="text-soft">({s.ai === 'off' ? 'no label yet' : `${Math.round(l.confidence * 100)}% sure`})</span></li>)}</ul> : <Empty title="Nothing to review">Every line is above the limit.</Empty>}{review.length > 12 && <p className="mt-2 text-soft">Showing the first 12. Open a case to see its other lines.</p>}</Card>
  </Page>
}
export function Rules() {
  const s = useStore((x) => x); const prop = RULES.find((r) => r.status === 'proposed')!
  const hit = CASES.filter((c) => CODES[c.code].item === 'drug' && c.urgency === 'urgent')
  return <Page title="Rule changes" lead="The Rules Watcher shows a proposed rule and the cases it would touch. It cannot approve anything. You can.">
    <Card title={`${prop.id}: urgent drug decisions in 24 hours`}><p>{prop.text}</p><p className="mt-1"><a className="link" href={prop.url} target="_blank" rel="noreferrer">{prop.cite}</a> <Badge tone="warn">Proposed, not law</Badge></p>
      <h3 className="mt-4 font-bold">Affected cases</h3><ul>{hit.map((c) => { const f = (x: boolean) => decisionDeadline(planOf(c.plan).type, 'drug', c.urgency, c.received_at, x).label; return <li key={c.id} className="mt-1"><Link className="tlink font-bold" to={`/app/cases/${c.id}`}>{c.id}</Link> {CODES[c.code].name}, {planOf(c.plan).name}: now {f(false)}; with the proposed rule {f(true)}.</li> })}</ul>
      <div className="mt-4 flex flex-wrap gap-2"><button className="btn-p" disabled={s.scenario} onClick={() => act.rule('approved')}>Approve 24-hour drug scenario</button><button className="btn" disabled={s.ruleDecision === 'rejected'} onClick={() => act.rule('rejected')}>{s.scenario ? 'End the scenario and reject' : 'Reject'}</button></div>
      <p className="mt-2 text-soft">This acts as the Rules Steward (demo). {s.ruleDecision === 'pending' ? 'No decision yet.' : s.scenario ? 'Scenario is on.' : 'Rejected. The rule in force is used.'} {s.ruleDecision !== 'pending' && <Link className="link" to="/audit">See the audit row</Link>}</p></Card>
    <Card title="Queue now: next 5 dates"><div aria-live="polite" data-testid="mini-queue"><QueueTable rows={queue(s).slice(0, 5)} /></div></Card>
    <Card title="All rule records"><table className="tbl stack"><thead><tr><th>Rule</th><th>What it says</th><th>From</th><th>Status</th><th>Source</th></tr></thead><tbody>{RULES.map((r) => <tr key={RULE_KEY(r)}><td className="font-semibold">{r.id}</td><td>{r.text}</td><td data-l="Dates">{r.from === '2000-01-01' ? 'Before 2026' : fmtDate(r.from)}{r.to && ` to ${fmtDate(r.to)}`}</td><td data-l="Status">{r.status === 'proposed' ? <Badge tone="warn">Proposed</Badge> : r.to ? <Badge>Ended</Badge> : <Badge tone="ok">In force</Badge>}</td><td data-l="Source"><a className="link" href={r.url} target="_blank" rel="noreferrer">{r.cite}</a></td></tr>)}</tbody></table></Card>
  </Page>
}
const STY = { full: 'Full sentences', shorthand: 'Shorthand', dictated: 'Dictated' } as const
export function AiPage() {
  const s = useStore((x) => x); const [e, setE] = useState(() => evaluate(baseModel())); const r = useJson<TestResults>('/test-results.json')
  const p = Object.values(e.byStyle).map((x) => x.pct), gap = Math.max(...p) - Math.min(...p)
  return <Page title="AI scores and settings" lead="The model reads sentences and gives each one a label. It was trained in your browser a moment ago, from 160 labelled sentences.">
    <Card title="Score on 40 sentences it never saw"><p className="text-3xl font-bold text-tealdk">{e.correct} of {e.total}</p><p>{e.warningErrors} absent or possible warning signs were read as present. The limit is zero.</p><div className="mt-4"><Bars max={100} rows={(Object.keys(STY) as (keyof typeof STY)[]).map((k) => ({ name: STY[k], v: e.byStyle[k].pct, note: `${e.byStyle[k].correct} of ${e.byStyle[k].total} (${e.byStyle[k].pct}%)` }))} /></div><p className="mt-3 font-semibold">{gap > 10 ? `Warning: the styles differ by ${gap} points. Check the weaker style by hand.` : `The styles differ by ${gap} points, within the 10-point limit.`}</p><button className="btn mt-3" onClick={() => setE(evaluate(baseModel()))}>Run the test again</button></Card>
    <Note tone="warn" title="Do not expect this score on real notes">The same author wrote the training and test sentences, so they share a style. A harder check, hiding each training sentence in turn, gives {r.data?.eval ? `${r.data.eval.leaveOneOut.correct} of ${r.data.eval.leaveOneOut.total}` : 'a lower score'}. The pilot must measure real, consented notes.</Note>
    <AiLevelCard />
    <Card title="Retraining in this browser">{s.modelLog.length ? <ul className="space-y-2">{s.modelLog.map((m, i) => <li key={i}>"{m.text}": {m.from} to {m.to}. Old score {m.old}/40, new score {m.next}/40. <b>{m.kept ? 'New model kept.' : 'Old model kept.'}</b></li>)}</ul> : <Empty title="No corrections yet">Change a label on any case page. The model retrains and is tested again before it is used.</Empty>}</Card>
  </Page>
}
export function Users() {
  return <Page title="Users and roles" lead="Demo users only. None of these people exist."><Card title="People"><table className="tbl stack"><thead><tr><th>Name</th><th>Role</th></tr></thead><tbody>{[['Rosa (demo)', 'Coordinator'], ...DOCTORS.map((d) => [d, 'Doctor']), ['Rules Steward (demo)', 'Rules Steward'], ['Clinic Admin (demo)', 'Admin']].map(([a, b]) => <tr key={a}><td className="font-semibold">{a}</td><td data-l="Role">{b}</td></tr>)}</tbody></table></Card>
    <Card title="What each role can do"><dl className="space-y-3">{(['coordinator', 'doctor', 'patient', 'steward', 'admin'] as const).map((r) => <div key={r}><dt className="font-bold">{ROLE_NAME[r]}</dt><dd className="text-soft">{ACTIONS.filter(([a]) => can(r, a)).map(([, n]) => n).join('. ')}.</dd></div>)}</dl><Link className="tlink" to="/security">See the full table and test it</Link></Card></Page>
}

function Check({ ok, no, label, children }: { ok?: boolean; no?: boolean; label: string; children: React.ReactNode }) { return <div className="flex flex-wrap items-center gap-2 border-b border-line py-2"><Badge tone={no ? 'none' : ok ? 'ok' : 'bad'}>{no ? 'Not run' : ok ? 'Passed' : 'Failed'}</Badge><b>{label}</b><span>{children}</span></div> }
export function Audit() {
  const s = useStore((x) => x); const r = useJson<TestResults>('/test-results.json'); const t = r.data
  const [v, setV] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null), [rt, setRt] = useState<{ p: string; st: number }[] | null>(null), [busy, setBusy] = useState(false)
  const tamper = () => { const c: AuditRow[] = structuredClone(s.audit); c[0] = { ...c[0], actor: 'Someone else' }; const x = verifyChain(c); setV(x.ok ? { tone: 'ok', text: 'No change found.' } : { tone: 'bad', text: `Chain broken at row ${x.badSeq}. We changed the name in a copy of row 1, and the check caught it. Your real log is not changed.` }) }
  const routes = async () => { setBusy(true); const out: { p: string; st: number }[] = []; const list = [...ALL_ROUTES]; await Promise.all(Array.from({ length: 6 }, async () => { for (let x = list.shift(); x; x = list.shift()) { try { out.push({ p: x[0], st: (await fetch(x[0] === '/' ? '/' : x[0] + '/', { cache: 'no-store' })).status }) } catch { out.push({ p: x[0], st: 0 }) } } })); setRt(out.sort((a, b) => a.p.localeCompare(b.p))); setBusy(false) }
  return <Page title="Audit" lead="Each row holds the fingerprint of the row before it. If someone edits a row, the chain breaks.">
    <Card title={`Log (${s.audit.length} rows)`}><div className="mb-3 flex flex-wrap gap-2"><button className="btn-p" onClick={() => { const x = verifyChain(s.audit); setV(x.ok ? { tone: 'ok', text: `Chain is whole. ${s.audit.length} rows checked.` } : { tone: 'bad', text: `Chain broken at row ${x.badSeq}.` }) }}>Verify chain</button><button className="btn" onClick={tamper}>Tamper with a copy</button></div>{v && <Note tone={v.tone} live>{v.text}</Note>}
      <ol className="mt-3 divide-y divide-line" data-testid="log">{[...s.audit].reverse().slice(0, 60).map((a) => <li key={a.seq} className="py-2"><p><b>{a.seq}. {a.action}</b></p><p className="text-sm text-soft">{fmtStamp(a.at)} · {a.actor}{a.before && ` · before: ${a.before.slice(0, 80)}`}</p>{a.after && (a.after.length > 100 ? <details><summary className="tlink cursor-pointer text-sm">Show the step records</summary><p className="text-sm">{a.after}</p></details> : <p className="text-sm">After: {a.after}</p>)}<p className="font-mono text-[13px] text-soft">{a.prev_hash.slice(0, 12)} &gt; {a.hash.slice(0, 12)}</p></li>)}</ol></Card>
    <Card title="Test results">{r.loading && <Loading what="Loading test results" />}{r.err && <Note tone="warn" title="Test results did not load"><button className="btn" onClick={r.retry}>Try again</button></Note>}
      {t && <><Check label="Unit tests" no={!t.unit} ok={t.unit?.failed === 0}>{t.unit && `${t.unit.passed} of ${t.unit.total} passed`}</Check><Check label="AI score" no={!t.eval} ok={!!t.eval && t.eval.correct >= 36 && t.eval.warningErrors === 0}>{t.eval && `${t.eval.correct} of ${t.eval.total}, ${t.eval.warningErrors} false warning signs`}</Check><Check label="Red team" no={!t.redteam} ok={!!t.redteam?.every((x) => x.refused)}>{t.redteam && `${t.redteam.filter((x) => x.refused).length} of ${t.redteam.length} attacks refused`}</Check><Check label="Browser test" no={!t.smoke} ok={!!t.smoke && Object.values(t.smoke.claims).every((c) => c.status === 'pass')}>{t.smoke && `${Object.values(t.smoke.claims).filter((c) => c.status === 'pass').length} of 10 features, ${t.smoke.routes.ok} of ${t.smoke.routes.checked} page loads`}</Check><Check label="Console errors" no={!t.smoke} ok={t.smoke?.consoleErrors === 0}>{t.smoke?.consoleErrors}</Check><Check label="Accessibility (axe-core)" no={!t.smoke} ok={t.smoke?.axe.violations === 0}>{t.smoke && `${t.smoke.axe.violations} problems on ${t.smoke.axe.pages} page checks`}</Check>
        {t.redteam && <details className="mt-2"><summary className="tlink cursor-pointer">The 10 attacks</summary><ol className="list-decimal pl-5">{t.redteam.map((x) => <li key={x.id}><b>{x.name}</b>: {x.refused ? 'refused' : 'NOT refused'}. {x.detail}</li>)}</ol></details>}{t.unit && <details><summary className="tlink cursor-pointer">All {t.unit.total} unit tests</summary><ul className="list-disc pl-5">{t.unit.tests.map((x) => <li key={x.name}>{x.name}: {x.status}</li>)}</ul></details>}</>}</Card>
    <Card title="Model changes">{s.modelLog.length ? <ul>{s.modelLog.map((m, i) => <li key={i}>Old {m.old}/40, new {m.next}/40, {m.warningErrors} false warnings: <b>{m.kept ? 'kept the new model' : 'kept the old model'}</b></li>)}</ul> : <p className="text-soft">None yet. Correct a label on a case page to start one.</p>}</Card>
    <Card title="Check routes now"><p>Asks this site for every page, live.</p><button className="btn mt-2" disabled={busy} onClick={routes}>{busy ? 'Checking' : 'Check routes now'}</button>{rt && <><p role="status" className="mt-2 font-bold">{rt.filter((x) => x.st === 200).length} of {rt.length} returned 200.</p><ul className="mt-1 columns-1 text-sm sm:columns-2">{rt.map((x) => <li key={x.p}>{x.st === 200 ? '200' : `Problem: ${x.st || 'no answer'}`} {x.p}</li>)}</ul></>}</Card>
  </Page>
}
