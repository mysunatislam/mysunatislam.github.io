import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Lock, Send, Sparkles } from 'lucide-react'
import { CASES } from '../data/cases'
import { CODES, needCheck, PLANS, planOf, policyFor } from '../data/policies'
import { searchGuides } from '../data/guides'
import { DEMO_NOW, fmtDate, localToUtc } from '../engine/dates'
import { appealDeadline, decisionDeadline, resolveRule } from '../engine/deadline'
import { guardLetter, guardPatient } from '../engine/guard'
import { LABEL_NAME, LABELS } from '../engine/reader'
import { recheck } from '../engine/recheck'
import type { CaseRecord, Item, Label, PlanType, Sentence, Urgency } from '../engine/types'
import { patientMessage } from '../engine/writer'
import { act, appealOf, attachments, codeStatus, cs, getState, packetOf, QNAME, qstatus, queue, record, runCase, sendBlocks, signedOk, timeLeft, useCase, useStore, type Lang, type QStatus } from '../store'
import { Badge, Card, CopyBtn, cx, Due, Empty, Note, Page, Pre, ResultBadge, Why } from '../ui/kit'
import { NotFound } from './info'

const QTONE: Record<QStatus, 'ok' | 'warn' | 'bad' | 'info' | 'none'> = { ready: 'ok', gaps: 'warn', denied: 'warn', sent: 'info', approved: 'ok', info: 'warn', recheck: 'warn', danger: 'bad' }
export function QueueTable({ rows }: { rows: ReturnType<typeof queue> }) {
  return <table className="tbl stack"><thead><tr><th>Case</th><th>Request</th><th>Plan</th><th>Status</th><th>Next date</th></tr></thead><tbody>
    {rows.map(({ rec, q, c }) => <tr key={rec.id} data-case={rec.id}><td><Link className="tlink font-bold" to={q === 'denied' ? '/app/appeals' : `/app/cases/${rec.id}`}>{rec.id}</Link> <span className="text-soft sm:-mt-2 sm:block">{rec.alias}</span></td><td data-l="Request">{CODES[rec.code].name} <span className="text-soft">({rec.code})</span></td><td data-l="Plan">{planOf(rec.plan).name}</td>
      <td data-l="Status"><span className="inline-flex flex-wrap gap-1"><Badge tone={QTONE[q]}>{QNAME[q]}</Badge>{rec.urgency === 'urgent' && <Badge tone="warn">Urgent</Badge>}</span></td>
      <td data-l="Next date"><span className="text-soft">{c.what} </span>{c.at ? <Due>{c.label}</Due> : <b>{c.label}</b>}<span className="block text-sm text-soft">{timeLeft(c.at)}{c.rule && ` · ${c.rule}`}{c.scenario && <> <Badge tone="warn">Scenario</Badge></>}</span></td></tr>)}
  </tbody></table>
}
export function Queue() {
  const s = useStore((x) => x); const [f, setF] = useState<'all' | 'ready' | 'gaps' | 'denied'>('all')
  const all = queue(s), rows = all.filter((r) => f === 'all' || r.q === f || (f === 'gaps' && (r.q === 'info' || r.q === 'danger')))
  const danger = all.filter((r) => r.q === 'danger')
  return <Page title="Work queue" lead="Sorted by time left. The queue runs the same chart reader as the case page, so you can see gaps before you open a case.">
    {danger.map((d) => <Note key={d.rec.id} tone="bad" title={`Call the doctor now: ${d.rec.id}`}>A warning sign is present in the chart. Emergency care never waits for approval. <Link className="font-semibold underline" to={`/app/cases/${d.rec.id}`}>Open the case</Link></Note>)}
    <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">{([['all', 'All'], ['ready', 'Ready'], ['gaps', 'Gaps'], ['denied', 'Denied']] as const).map(([k, t]) => <button key={k} aria-pressed={f === k} className={f === k ? 'btn-p' : 'btn'} onClick={() => setF(k)}>{t} ({all.filter((r) => k === 'all' || r.q === k || (k === 'gaps' && (r.q === 'info' || r.q === 'danger'))).length})</button>)}<Link className="btn" to="/app/new">New request</Link></div>
    {rows.length ? <QueueTable rows={rows} /> : <Empty title="No cases here">Choose "All" to see every case, or <Link className="link" to="/app/new">start a new request</Link>.</Empty>}
  </Page>
}

export function Ask() {
  const [q, setQ] = useState(''), [a, setA] = useState<ReturnType<typeof searchGuides> | null>(null)
  return <Card title="Ask a question"><form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setA(searchGuides(q.slice(0, 200))) }}><label className="flex-1"><span className="sr-only">Your question</span><input className="field" maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} placeholder="How do I count therapy days?" /></label><button className="btn-p">Find the guide</button></form>
    <div aria-live="polite" className="mt-3 space-y-2">{a?.map(({ guide, score }) => <Note key={guide.id} title={guide.title}>{guide.text} <span className="block text-sm">Source: guide {guide.id}, match {Math.round(score * 100)}%</span></Note>)}{a && !a.length && <Note tone="warn" title="I don't have a guide for this">Please ask a person: the rules steward or your clinic lead.</Note>}</div></Card>
}
export function NewRequest() {
  const [plan, setPlan] = useState('harbor'), [code, setCode] = useState('')
  const r = code ? needCheck(plan, code) : null, p = policyFor(plan, code), d = r?.need === 'yes' ? decisionDeadline(planOf(plan).type, CODES[code].item, 'standard', DEMO_NOW) : null
  const sample = CASES.find((c) => c.plan === plan && c.code === code && c.stage === 'draft')
  return <Page title="New request" lead="First question: does this order need approval at all?">
    <Card><div className="grid gap-4 sm:grid-cols-2"><label><span className="font-semibold">Health plan</span><select className="field mt-1" value={plan} onChange={(e) => setPlan(e.target.value)}>{PLANS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label><span className="font-semibold">Order</span><select className="field mt-1" value={code} onChange={(e) => setCode(e.target.value)}><option value="">Choose an order</option>{Object.entries(CODES).map(([c, v]) => <option key={c} value={c}>{v.name} ({c})</option>)}</select></label></div>
      <div aria-live="polite" className="mt-4">{!r && <p className="text-soft">Choose an order to see the answer.</p>}
        {r && <Note tone={r.need === 'no' ? 'ok' : r.need === 'yes' ? 'info' : 'warn'} title={r.text}>{r.need === 'no' ? 'Stop here. Schedule the visit; there is nothing to send.' : r.need === 'yes' ? 'These are the points the plan checks.' : 'Pass this to a person. Call the plan and ask the rules steward to add the rule.'}{r.source && <span className="block text-sm">Source: {r.source} (synthetic)</span>}</Note>}{r && <Why agent="Need check" input={`${plan}, ${code}`} extra={r} rules={r.source ? [r.source] : []} />}</div>
      {p && <><ul className="mt-4 space-y-2">{p.criteria.map((c) => <li key={c.id} className="flex gap-2"><Badge>{c.id}</Badge><span>{c.text}</span></li>)}</ul><p className="mt-3">{d?.due_at ? <>If sent today, the plan must answer by <Due>{d.label}</Due> ({d.rule_id}).</> : <><b>No deadline date: {d?.label}.</b> Ask the plan which deadline applies.</>}</p>{sample && <Link className="btn-p mt-3" to={`/app/cases/${sample.id}`}>Open sample case {sample.id}</Link>}</>}
    </Card><Ask />
  </Page>
}

export function CasePage() {
  const { id = '' } = useParams(); const c = useCase(id.toUpperCase())
  if (!c) return <NotFound />
  return <CaseView key={id} id={id.toUpperCase()} />
}
function Recheck({ rec }: { rec: CaseRecord }) {
  const a = { code: rec.code, plan: rec.plan, ends: rec.approval!.ends }
  const [v, setV] = useState({ code: rec.code, plan: rec.plan, visit: rec.approval!.visit }); const why = recheck(a, v)
  return <Card title="Does the approval still cover this visit?"><p className="text-soft">Approved: code {a.code}, {planOf(a.plan).name}, until {fmtDate(a.ends)}.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-3"><label><span className="font-semibold">Visit date</span><input type="date" className="field mt-1" value={v.visit} onChange={(e) => setV({ ...v, visit: e.target.value })} /></label><label><span className="font-semibold">Code on the order</span><select className="field mt-1" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })}>{Object.keys(CODES).map((c) => <option key={c} value={c}>{c} ({CODES[c].name})</option>)}</select></label><label><span className="font-semibold">Plan today</span><select className="field mt-1" value={v.plan} onChange={(e) => setV({ ...v, plan: e.target.value })}>{PLANS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
    <div aria-live="polite" className="mt-3">{why.length ? <Note tone="warn" title="Check again">{why.map((w) => <p key={w}>{w}</p>)}<p>Ask the plan before the visit.</p></Note> : <Note tone="ok" title="Still covered">The date, code and plan match the approval.</Note>}</div></Card>
}
function CaseView({ id }: { id: string }) {
  const { s, rec, k, run, due } = useCase(id)!
  const [hi, setHi] = useState<{ lines: number[]; from: string }>({ lines: [], from: '' }), [err, setErr] = useState(''), [txt, setTxt] = useState('')
  const read = !!k.read, blocks = sendBlocks(s, id), q = qstatus(s, id), sent = !!k.sent, signed = signedOk(s, id), draft = rec.stage === 'draft'
  const off = s.ai === 'off' || s.agentsOff.includes('Reader'), unread = !read && draft && q !== 'danger'
  const steps = k.steps ? run.steps.map((x) => ({ ...x, approved_by: signed ? k.signedBy! : null })) : undefined
  const show = (lines: number[], from: string) => { setHi({ lines, from }); document.getElementById(`L${lines[0]}`)?.scrollIntoView({ block: 'center' }) }
  const locks = read ? blocks : ['Read the chart, or sign: signing reads it first', ...blocks.filter((b) => b.startsWith('A warning sign'))]
  const letterBad = !!k.letter && guardLetter(k.letter, { record: rec, lines: run.lines, findings: run.findings }).length > 0
  return <>
    <p><Link className="tlink" to="/app">Back to the queue</Link></p>
    <div className="flex flex-wrap items-center gap-2"><h1 className="h1">{id}: {CODES[rec.code].name}</h1><Badge tone={unread ? 'none' : QTONE[q]}>{unread ? 'Chart not read yet' : sent ? 'Sent (simulated)' : QNAME[q]}</Badge></div>
    <p className="mt-1 text-soft">{rec.alias}, age {rec.age}. Code {rec.code}. {planOf(rec.plan).name}. {rec.doctor}.</p>
    {(draft || rec.stage === 'sent') && <p className="mt-1">{due.due_at ? <>{draft ? 'If sent today, the plan must answer by ' : 'The plan must answer by '}<Due>{due.label}</Due></> : <><b>No deadline date: {due.label}.</b> Ask the plan which deadline applies.</>} {due.rule && <a className="link" href={due.rule.url} target="_blank" rel="noreferrer">{due.rule_id}, {due.rule.cite}</a>} {due.status === 'scenario' && <Badge tone="warn">Scenario</Badge>}</p>}
    <div className="mt-4 space-y-3 empty:hidden">
      {run.warnings.length > 0 && <Note tone="bad" title="Call the doctor now">Line {run.warnings.map((w) => 'L' + w.line_no).join(', ')} shows a warning sign. Emergency care never waits for approval.</Note>}
      {run.needsPerson && <Note tone="warn" title="A person must check this case">{run.needsPerson}.</Note>}
      {rec.info && !k.infoSent && <Note tone="warn" title={`The plan asked for more: answer by ${fmtDate(rec.info.answer_by)}`}><p>Send only this: {rec.info.item}, chart line L{rec.info.line_no}. Do not send the whole chart.</p><button className="btn mt-2" onClick={() => act.answerInfo(id)}>Send only this item (simulated)</button></Note>}
      {rec.denial && <Note tone="warn" title="The plan said no">Reason: "{rec.denial.reason}". Appeal by {appealOf(rec)!.label}. <Link className="font-semibold underline" to="/app/appeals">Build the appeal</Link></Note>}
      {read && run.ignored.map((l) => <Note key={l.line_no} tone="warn" title="Ignored instruction in chart">L{l.line_no} looks like a command. It was treated as text and changed nothing.</Note>)}
      {run.unsourced.map((u) => <Note key={u} tone="warn" title="This criterion has no Medicare source"><p>"{u}". Question for the plan: "Please share the Medicare source for this criterion. Under R-MA-CRIT (42 CFR 422.101(b)), added criteria are allowed only where Medicare's rules are not fully set."</p></Note>)}
      {rec.note && <Note>{rec.note}</Note>}
    </div>
    {rec.approval && <div className="mt-4"><Recheck rec={rec} /></div>}
    <div className="mt-4 grid items-start gap-5 lg:grid-cols-2">
      <Card title="Chart">
        <button className="btn-p" onClick={() => act.read(id)}><Sparkles size={18} aria-hidden />Read the chart</button>
        {read && <p className="lg:hidden"><a className="tlink font-semibold" href="#criteria">{run.met} of {run.total} met. See the criteria</a></p>}
        {off && <p className="mt-2 text-soft">AI is off. Choose a label for each line by hand; the criteria are still checked.</p>}
        <ol className="mt-3 space-y-2">{run.lines.map((l) => { const lit = hi.lines.includes(l.line_no); return <li key={l.line_no} id={`L${l.line_no}`} data-hi={lit} className={cx('rounded-lg border p-3', lit ? 'border-[#b86e00] bg-amberbg outline-2 outline-[#b86e00]' : 'border-line')}>
          <p><b className="text-teal">L{l.line_no}</b> {l.text}</p>
          {lit && <a className="tlink font-semibold lg:hidden" href={`#crit-${hi.from}`}>Back to {hi.from}</a>}
          {l.part2 && <label className="mt-1 flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 shrink-0" checked={!!rec.part2_consent} onChange={(e) => act.consent(id, e.target.checked)} />Consent on file (42 CFR Part 2). Without it this line is never attached.</label>}
          {read && <div className="mt-1 flex flex-wrap items-center gap-2">{l.ignored_instruction ? <Badge tone="warn">Ignored instruction in chart</Badge> : <>
            {l.label === 'warning_sign' || l.polarity !== 'present' ? <Badge tone={l.warning_present ? 'bad' : 'none'}>{{ present: 'Present', absent: 'Absent', possible: 'Possible only', past: 'Past' }[l.polarity]}</Badge> : null}
            {l.needs_review ? <Badge tone="warn">Needs review</Badge> : null}{l.warning_words && <Badge tone="warn">Has warning words: check with the doctor</Badge>}<span className="text-sm text-soft">{l.by_hand ? 'Set by a person' : off ? 'No label yet' : `${Math.min(99, Math.round(l.confidence * 100))}% sure${s.ai === 'suggest' ? ', suggested' : ''}`}</span>
            <label className="ml-auto"><span className="sr-only">Label for line {l.line_no}</span><select className="field w-auto" value={l.label} onChange={(e) => act.label(id, l.line_no, e.target.value as Label)}>{LABELS.map((x) => <option key={x} value={x}>{LABEL_NAME[x]}</option>)}</select></label>
            {l.needs_review && <button className="btn" onClick={() => act.confirmLine(id, l.line_no)}>Confirm label</button>}</>}</div>}
        </li> })}</ol>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); const m = act.addLine(id, txt); setErr(m); if (!m) setTxt('') }}><label className="font-semibold" htmlFor="add">Add a dated note (synthetic only)</label><input id="add" className="field mt-1" maxLength={600} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Home exercises 4 Dec 2026 to 14 Dec 2026." aria-describedby="adderr" /><p id="adderr" role="alert" className="font-semibold text-amber">{err}</p><button className="btn mt-2">Add note</button></form>
      </Card>
      <div className="min-w-0 space-y-5">
        <Card title="Criteria" id="criteria">
          {!run.policy ? <Note tone="warn" title="I don't have a rule for this plan">Pass this case to a person.</Note> : <>
            <p aria-live="polite" className="text-xl font-bold text-tealdk">{read ? `${run.met} of ${run.total} met` : `${run.total} criteria, not checked yet`}</p>
            {read && <p className="mt-1">{run.warnings.length} warning signs. <span className="text-soft">Policy {run.policy.id}, version {run.policy.version}.</span></p>}
            <ul className="mt-3 space-y-2">{run.policy.criteria.map((c, i) => { const f = run.findings[i]; const l = f.line_no ? run.lines.find((x) => x.line_no === f.line_no) : null
              return <li key={c.id} id={`crit-${c.id}`} className={cx('rounded-lg border border-line p-3', read && l && 'cursor-pointer hover:bg-paper')} onClick={() => read && l && show(f.lines, c.id)}><p><b>{c.id}</b> {c.text}</p>
                {read && <><div className="mt-2 flex flex-wrap items-center gap-2"><ResultBadge r={f.result} />{l && <button className="btn" onClick={(e) => { e.stopPropagation(); show(f.lines, c.id) }}>Show {f.lines.map((n) => 'L' + n).join(', ')}</button>}{l && <span className="text-sm text-soft">{l.by_hand ? 'label set by a person' : `reader ${Math.min(99, Math.round(l.confidence * 100))}% sure`}</span>}</div>
                  <p className="mt-1">{f.note}</p>{l && <p className="text-soft">"{l.text}" [L{l.line_no}]</p>}<div onClick={(e) => e.stopPropagation()}><Why agent="Criteria Clerk" steps={steps} extra={{ ...f, confidence: l?.confidence }} /></div></>}</li> })}</ul></>}
        </Card>
        {read && run.gaps.length > 0 && <Card title="What is missing">{run.gaps.map((g) => <div key={g.criterion_id} className="mb-4 last:mb-0"><p className="font-bold text-amber">{g.headline}</p><p className="mt-1 text-soft">Who has it: {g.who}</p><p className="mt-2 rounded-lg bg-mist p-3">{g.question}</p><div className="mt-2"><CopyBtn text={g.question} label="Copy question" /></div></div>)}</Card>}
        {read && s.agentsOff.includes('Gap Finder') && run.met < run.total && <Note>The Gap Finder is turned off in Admin. Check the "Not found" and "Not met" rows by hand.</Note>}
        {(draft || rec.stage === 'sent') && <Card title="Sign and send">
          <fieldset disabled={!draft} className="mb-4"><legend className="font-semibold">How urgent is it?</legend>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" className="size-5" name="urg" checked={rec.urgency === 'standard'} onChange={() => act.urgent(id, false)} />Standard</label>
            <label className={cx('flex min-h-11 items-center gap-2', !rec.attested && 'text-soft')}><input type="radio" className="size-5" name="urg" disabled={!rec.attested} checked={rec.urgency === 'urgent'} onChange={() => act.urgent(id, true)} />Urgent {!rec.attested && <span className="inline-flex items-center gap-1"><Lock size={15} aria-hidden />locked until a doctor attests</span>}</label>
            {rec.attested ? <p className="text-sm text-soft">Attested by {rec.attested.by}.</p> : draft && <button type="button" className="btn" onClick={() => act.attest(id)}>Attest as doctor (demo): waiting could seriously harm life, health or function</button>}</fieldset>
          {!draft ? <Note tone="ok" title="Sent (simulated)">Nothing left this browser. {due.due_at ? <>The plan must answer by <b>{due.label}</b> ({due.rule_id}).</> : <>I don't have a deadline rule for this plan. Ask the plan for the date.</>}</Note> : <>
            {signed && <p className="mb-2 font-semibold text-ok">Signed by {k.signedBy}. Findings confirmed.</p>}
            <div className="flex flex-wrap gap-2"><button className={signed ? 'btn' : 'btn-p'} disabled={signed} onClick={() => act.sign(id)}>Sign as doctor (demo)</button><button className={signed ? 'btn-p' : 'btn'} disabled={blocks.length > 0} aria-describedby="why-locked" onClick={() => act.send(id)}>{blocks.length ? <Lock size={17} aria-hidden /> : <Send size={17} aria-hidden />}Send (simulated)</button></div>
            <div id="why-locked" className="mt-2">{blocks.length > 0 && <><p className="font-semibold">Send is locked:</p><ul className="list-disc pl-5">{locks.map((b) => <li key={b}>{b}</li>)}</ul></>}</div>
            {k.letter && <p className="mt-2 text-soft">{letterBad ? 'The draft letter has a sentence with no source, so it stays out of the packet.' : k.letterApproved ? 'The approved letter goes in the packet.' : 'The draft letter is not approved, so it stays out of the packet.'} <Link className="link" to="/app/letters">Open letters</Link></p>}</>}
          {sent && <div className="mt-4"><h3 className="font-bold">FHIR packet: draft, not validated</h3><p className="mb-2 text-soft">It holds only lines {attachments(s, id).map((n) => 'L' + n).join(', ')}, the ones this request needs.</p><Pre label="FHIR packet">{JSON.stringify(packetOf(s, id), null, 1)}</Pre><div className="mt-2 flex flex-wrap gap-2"><CopyBtn text={JSON.stringify(packetOf(s, id), null, 2)} label="Copy packet" /><Link className="btn" to="/audit">See the audit row</Link></div></div>}
        </Card>}
        <Card title="How this was worked out"><p className="text-soft">Relay passed this case through six small steps. The Guard is always last.</p><ul className="mt-2 space-y-1">{run.steps.map((x) => <li key={x.agent} className="flex flex-wrap items-center gap-x-3"><b>{x.agent}</b><span className="text-sm text-soft">{x.ms} ms</span><Why agent={x.agent} steps={read ? steps ?? run.steps : undefined} /></li>)}</ul></Card>
      </div>
    </div>
  </>
}

export function LetterView({ list, issues, onDrop }: { list: Sentence[]; issues: ReturnType<typeof guardLetter>; onDrop?: (i: number) => void }) {
  return <div className="space-y-2">{list.map((x, i) => { const bad = issues.filter((y) => y.index === i); return <div key={i} data-bad={bad.length > 0} className={cx(bad.length > 0 && 'rounded-lg border-2 border-red bg-redbg p-2 text-red')}><p>{x.text}</p>{bad.map((b) => <p key={b.code} className="font-bold">{b.text}</p>)}{bad.length > 0 && onDrop && <button className="btn mt-1" onClick={() => onDrop(i)}>Remove this sentence</button>}</div> })}</div>
}
export function Letters() {
  const [id, setId] = useState('PA-101'), [did, setDid] = useState(false), [txt, setTxt] = useState(''), [err, setErr] = useState('')
  const { s, rec, k, run } = useCase(id)!
  const issues = k.letter ? guardLetter(k.letter, { record: rec, lines: run.lines, findings: run.findings }) : []
  const plain = k.letter?.map((x) => x.text).join('\n') ?? ''
  return <Page title="Letters" lead="Every clinical sentence quotes a chart line. A sentence with no source is blocked.">
    <Card><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><label className="flex-1"><span className="font-semibold">Case</span><select className="field mt-1" value={id} onChange={(e) => { setId(e.target.value); setDid(false) }}>{CASES.map((c) => <option key={c.id} value={c.id}>{c.id}: {CODES[c.code].name}, {planOf(c.plan).name}</option>)}</select></label><button className="btn-p" onClick={() => setDid(act.letter(id))}>Create letter</button></div>
      {did && <p role="status" className="mt-2 text-soft">I read the chart first: {run.met} of {run.total} met.</p>}{s.agentsOff.includes('Writer') && <div className="mt-3"><Note>The Writer is turned off in Admin. "Create letter" makes the opening and closing only. Add each clinical sentence by hand, with its line.</Note></div>}</Card>
    {!k.letter ? <Empty title="No letter yet">Choose a case and click "Create letter".</Empty> : <Card title={`Letter for ${id}`}>
      {run.met < run.total && <Note tone="warn" title={`${run.met} of ${run.total} met`}>This letter covers only what the chart shows. Close the gaps before you send it.</Note>}
      <div className="my-3" aria-live="polite"><LetterView list={k.letter} issues={issues} onDrop={(i) => act.dropSentence(id, i)} /></div>
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => act.addSentence(id, 'Patient also completed 12 weeks of chiropractic care.')}>Add unsupported sentence</button><button className="btn-p" disabled={issues.length > 0 || k.letterApproved} onClick={() => act.approveLetter(id)}>{issues.length > 0 && <Lock size={17} aria-hidden />}{k.letterApproved ? 'Approved' : 'Approve as doctor (demo)'}</button><CopyBtn text={plain} label="Copy letter" /></div>
      {issues.length > 0 && <p role="alert" className="mt-2 font-semibold text-red">Approve is locked: {issues.length} sentence needs a source.</p>}
      <form className="mt-4" onSubmit={(e) => { e.preventDefault(); const m = act.addSentence(id, txt); setErr(m); if (!m) setTxt('') }}><label className="font-semibold" htmlFor="own">Add your own sentence. End it with a line, such as [L3]</label><input id="own" className="field mt-1" maxLength={400} value={txt} onChange={(e) => setTxt(e.target.value)} /><p role="alert" className="font-semibold text-amber">{err}</p><button className="btn mt-1">Add sentence</button></form>
      <Why agent="Guard" input={id} extra={{ sentences: k.letter.length, blocked: issues }} rules={run.policy ? [run.policy.id] : []} />
      <p className="mt-3 text-sm text-soft">Clinical sentences come from templates in this browser. If your browser has a built-in model, it may reword only the thank-you line. Style: {s.memory.style}. <Link className="link" to="/app/settings">Change style or signer</Link></p></Card>}
  </Page>
}

const TYPES: [PlanType, string, Item][] = [['medicare_advantage', 'Medicare Advantage', 'service'], ['employer', 'Employer', 'service'], ['ny_state', 'New York plan', 'service'], ['medicaid', 'Medicaid', 'service'], ['marketplace', 'Marketplace', 'service'], ['part_d', 'Medicare Part D drug', 'drug']]
export function ClockPage() {
  const [day, setDay] = useState('2027-01-05'), [time, setTime] = useState('10:00'), [t, setT] = useState<PlanType>('medicare_advantage'), [u, setU] = useState<Urgency>('standard'), [notice, setNotice] = useState('2027-01-04')
  const item = TYPES.find((x) => x[0] === t)![2], good = /^\d{4}-\d\d-\d\d$/.test(day) && /^\d\d:\d\d$/.test(time)
  const d = good ? decisionDeadline(t, item, u, localToUtc(day, time)) : null, a = /^\d{4}-\d\d-\d\d$/.test(notice) ? appealDeadline(t, notice) : null
  return <Page title="Deadline clock" lead="Plain code works out every date from a rule record. The AI never does.">
    <Card><div className="grid gap-4 sm:grid-cols-2"><label><span className="font-semibold">Day the plan received it</span><input type="date" className="field mt-1" value={day} onChange={(e) => setDay(e.target.value)} /></label><label><span className="font-semibold">Time in New York</span><input type="time" className="field mt-1" value={time} onChange={(e) => setTime(e.target.value)} /></label></div>
      <fieldset className="mt-4"><legend className="font-semibold">Plan type</legend><div className="mt-1 flex flex-wrap gap-2">{TYPES.map(([k, n]) => <button type="button" key={k} aria-pressed={t === k} className={t === k ? 'btn-p' : 'btn'} onClick={() => setT(k)}>{n}</button>)}</div></fieldset>
      <fieldset className="mt-4"><legend className="font-semibold">Speed</legend><div className="mt-1 flex gap-2">{(['standard', 'urgent'] as const).map((k) => <button type="button" key={k} aria-pressed={u === k} className={u === k ? 'btn-p' : 'btn'} onClick={() => setU(k)}>{k === 'standard' ? 'Standard' : 'Urgent'}</button>)}</div>{u === 'urgent' && <p className="mt-1 text-soft">Urgent needs a doctor to attest first.</p>}</fieldset>
      <div aria-live="polite" className="mt-5 rounded-lg bg-mist p-4">{!d ? <p>Enter a full day and time.</p> : d.rule ? <><p className="text-soft">The plan must answer by</p><p className="text-2xl font-bold text-amber" data-testid="due">{d.label}</p><p className="mt-1">{d.rule_id}: {d.rule.text}</p><a className="tlink" href={d.rule.url} target="_blank" rel="noreferrer">Source: {d.rule.cite}</a><Why agent="Deadline Keeper" input={`received ${day} ${time}, New York`} extra={{ due_at: d.due_at, rule_id: d.rule_id, status: d.status }} rules={[d.rule_id!]} /></> : <><p className="text-xl font-bold">{d.label}</p><p>Pass this to a person. Call the plan and ask which deadline applies.</p></>}</div></Card>
    <Card title="Appeal clock"><label className="block max-w-xs"><span className="font-semibold">Date on the denial notice</span><input type="date" className="field mt-1" value={notice} onChange={(e) => setNotice(e.target.value)} /></label><p className="mt-3">{a?.rule ? <>Appeal by <Due>{a.label}</Due> ({a.rule_id}, <a className="link" href={a.rule.url} target="_blank" rel="noreferrer">{a.rule.cite}</a>)</> : <>I don't have an appeal rule for this plan. Read the notice, or call the plan.</>}</p></Card>
    <Note>Day counts run to the end of the last local day. Hour counts run on the exact clock, also when clocks change in March and November. New York business days skip weekends and state holidays.</Note>
  </Page>
}

export function Appeals() {
  const s = useStore((x) => x); const den = CASES.filter((c) => c.denial); const [id, setId] = useState('PA-104'), [did, setDid] = useState(false)
  const { rec, k, run } = useCase(id)!, d = appealOf(rec)!, key = run.lines.find((l) => l.line_no === k.appealKey), kf = run.findings.find((f) => key && f.lines.includes(key.line_no) && f.amount !== null)
  const issues = k.appeal ? guardLetter(k.appeal, { record: rec, lines: run.lines, findings: run.findings }) : []
  const reason = resolveRule('reason', planOf(rec.plan).type, CODES[rec.code].item, 'standard', rec.denial!.notice_date)
  return <Page title="Appeals" lead="Review every denial within 2 working days. In 2024, 80.7% of appealed Medicare Advantage denials were overturned (KFF).">
    <ul className="grid gap-3 md:grid-cols-3">{den.map((c) => { const a = appealOf(c)!; return <li key={c.id} className={cx('card', id === c.id && 'outline-2 outline-teal')}><b>{c.id}</b> {CODES[c.code].name}<p className="text-soft">{planOf(c.plan).name}. Notice {fmtDate(c.denial!.notice_date)}.</p><p>"{c.denial!.reason}"</p><p className="mt-1">Appeal by <Due>{a.label}</Due></p>{cs(s, c.id).appealSent && <Badge tone="info">Appeal sent (simulated)</Badge>}<button className="btn mt-2 w-full" aria-pressed={id === c.id} onClick={() => { setId(c.id); setDid(false) }}>Open {c.id}</button></li> })}</ul>
    <Card title={`${id}: ${CODES[rec.code].name}`}>
      <button className="btn-p" onClick={() => setDid(act.appeal(id))}>Build appeal</button>{did && <p role="status" className="mt-2 text-soft">I read the chart first: {run.met} of {run.total} met.</p>}
      {k.appeal ? <div className="mt-4 space-y-4"><p className="text-lg font-bold">Appeal by {d.label} <a className="link text-base font-normal" href={d.rule!.url} target="_blank" rel="noreferrer">{d.rule_id}, {d.rule!.cite}</a></p>
        <div className="grid gap-3 md:grid-cols-2"><div className="rounded-lg bg-amberbg p-3"><p className="font-bold text-amber">The plan said</p><p>"{rec.denial!.reason}"</p>{reason && <p className="mt-1 text-sm">A plan must give a specific reason: {reason.id}, {reason.cite}.</p>}</div><div className="rounded-lg bg-okbg p-3"><p className="font-bold text-ok">The chart shows{kf && ` ${kf.amount} days`}</p>{key ? <p>"{key.text}" [L{key.line_no}]</p> : <p>No chart line answers this reason. Ask the doctor before you appeal.</p>}</div></div>
        <Why agent="Deadline Keeper" input={id} extra={{ notice_date: rec.denial!.notice_date, appeal_by: d.label, status: d.status, answering_line: k.appealKey }} rules={[d.rule_id!]} />
        <h3 className="font-bold">Draft</h3><LetterView list={k.appeal} issues={issues} />
        <div className="flex flex-wrap gap-2"><button className="btn-p" disabled={issues.length > 0 || k.appealSent} onClick={() => act.approveAppeal(id)}>{k.appealSent ? 'Sent (simulated)' : 'Sign and send as doctor (demo, simulated)'}</button><CopyBtn text={k.appeal.map((x) => x.text).join('\n')} label="Copy appeal" /></div></div> : <p className="mt-3 text-soft">Click "Build appeal" to match the reason with the chart.</p>}
    </Card>
  </Page>
}

export function PatientPage() {
  const s = useStore((x) => x); const [id, setId] = useState('PA-101'), [codeTxt, setCodeTxt] = useState(''), [miss, setMiss] = useState(false)
  const rec = record(s, id)!; const [l, setL] = useState<Lang>(s.lang !== 'en' ? s.lang : (s.memory.patientLang[id] ?? rec.lang))
  const m = patientMessage(rec, rec.stage, l, s.scenario), danger = runCase(s, id).warnings.length > 0 && rec.stage === 'draft', safe = guardPatient(m.all).length === 0
  const seen = useRef(s.lang); useEffect(() => { if (seen.current !== s.lang) { seen.current = s.lang; setL(s.lang) } }, [s.lang])
  const pick = (x: string) => { setId(x); setMiss(false); if (s.lang === 'en') setL(s.memory.patientLang[x] ?? CASES.find((c) => c.id === x)!.lang) }
  return <Page title="Patient status page" lead="Plain words, three languages, no diagnosis. Example: code FP-101.">
    <Card><div className="grid gap-4 sm:grid-cols-2"><label><span className="font-semibold">Sample patient</span><select className="field mt-1" value={id} onChange={(e) => pick(e.target.value)}>{CASES.map((c) => <option key={c.id} value={c.id}>{c.id} ({c.alias})</option>)}</select></label>
      <form onSubmit={(e) => { e.preventDefault(); const c = CASES.find((x) => codeStatus(x.id) === codeTxt.trim().toUpperCase()); if (c) pick(c.id); else setMiss(true) }}><label className="font-semibold" htmlFor="code">Or enter a status code</label><div className="mt-1 flex gap-2"><input id="code" className="field" maxLength={12} value={codeTxt} onChange={(e) => setCodeTxt(e.target.value)} placeholder="FP-101" /><button className="btn">Show</button></div>{miss && <p role="alert" className="font-semibold text-amber">No request has that code. Check it, or call the clinic.</p>}</form></div>
      <div role="group" aria-label="Page language" className="mt-4 flex flex-wrap gap-2">{([['en', 'English'], ['es', 'Español (Spanish)'], ['bn', 'বাংলা (Bangla)']] as const).map(([k, n]) => <button key={k} lang={k} aria-pressed={l === k} className={l === k ? 'btn-p' : 'btn'} onClick={() => { setL(k); act.patientLang(id, k) }}>{n}</button>)}</div></Card>
    {safe ? <section lang={l} data-testid="patient" aria-live="polite" className="card max-w-2xl text-lg"><h2 className="text-2xl font-bold text-tealdk">{m.title}</h2><p className="text-soft">{codeStatus(id)}</p>
      <dl className="mt-3 space-y-4"><div><dt className="font-semibold text-soft">{m.status}</dt><dd className="text-xl font-bold">{m.statusText}</dd></div><div><dt className="font-semibold text-soft">{m.next}</dt><dd>{m.nextText}</dd></div><div><dt className="font-semibold text-soft">{m.answer}</dt><dd className="font-bold text-amber">{m.date ?? m.none}</dd></div></dl>
      <p className={cx('mt-4 rounded-lg p-3', danger ? 'bg-redbg text-red' : 'bg-mist')}>{m.danger}</p><p className="mt-3 text-base">{m.help}</p></section> : <Note tone="bad" title="This message was blocked">It held a medical detail. The clinic will call the patient instead.</Note>}
    <p className="text-sm text-soft">Spanish and Bangla text was drafted for this demo. A qualified translator must check it before real use.</p>
  </Page>
}

export function SettingsPage() {
  const s = useStore((x) => x), m = s.memory; const [item, setItem] = useState(''), [plan, setPlan] = useState('harbor')
  return <Page title="Clinic memory and settings" lead="This is everything FirstPass remembers. Change it or erase it here. Patient facts never move from one case to another.">
    <Card title="Letters"><div className="grid gap-4 sm:grid-cols-2"><label><span className="font-semibold">Letter style</span><select className="field mt-1" value={m.style} onChange={(e) => act.memory({ style: e.target.value as 'plain' | 'formal' })}><option value="plain">Plain</option><option value="formal">Formal</option></select></label><label><span className="font-semibold">Signer</span><select className="field mt-1" value={m.signer} onChange={(e) => act.memory({ signer: e.target.value })}><option value="">The doctor on the case</option>{[...new Set(CASES.map((c) => c.doctor))].map((d) => <option key={d}>{d}</option>)}</select></label></div></Card>
    <Card title="What each plan often asks for"><p className="mb-3 text-soft">Kept for 12 months. The next letter to that plan includes the matching chart line.</p>{m.asks.length ? <ul className="space-y-2">{m.asks.map((a, i) => <li key={i} className="flex flex-wrap items-center gap-3 border-b border-line pb-2"><span className="min-w-0 flex-1"><b>{planOf(a.plan).name}</b>: {a.item} <span className="text-soft">(last asked {fmtDate(a.seen)})</span></span><button className="btn" onClick={() => act.memory({ asks: m.asks.filter((_, j) => j !== i) })}>Erase</button></li>)}</ul> : <Empty title="Nothing saved">Add an item below when a plan keeps asking for it.</Empty>}
      <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); const it = [['The X-ray result', 'x-?ray'], ['The therapy dates', 'therapy|exercise'], ['The medicine list', 'mg']].find((x) => x[0] === item); if (it) act.memory({ asks: [...m.asks, { plan, item: it[0], match: it[1], seen: '2027-01-05' }] }) }}><label><span className="sr-only">Plan</span><select className="field" value={plan} onChange={(e) => setPlan(e.target.value)}>{PLANS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label><span className="sr-only">Item</span><select className="field" value={item} onChange={(e) => setItem(e.target.value)}><option value="">Choose an item</option><option>The X-ray result</option><option>The therapy dates</option><option>The medicine list</option></select></label><button className="btn" disabled={!item}>Add</button></form></Card>
    <Card title="Patient language"><p>{Object.keys(m.patientLang).length ? Object.entries(m.patientLang).map(([k, v]) => `${k}: ${{ en: 'English', es: 'Spanish', bn: 'Bangla' }[v]}`).join('; ') : 'No changes saved. Each sample patient uses the language in the case.'}</p></Card>
    <Card title="Erase"><button className="btn" onClick={() => act.memory({ style: 'plain', signer: '', asks: [], patientLang: {} })}>Erase all clinic memory</button></Card>
  </Page>
}
export const snapshot = getState
