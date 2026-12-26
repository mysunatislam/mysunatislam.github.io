import { useMemo, useSyncExternalStore } from 'react'
import { CASES } from './data/cases'
import { CODES, planOf } from './data/policies'
import { TRAINING } from './data/training'
import { appendRow } from './engine/audit'
import { DEMO_NOW, fmtDate, localDate, localToUtc } from './engine/dates'
import { appealDeadline, decisionDeadline, type Deadline } from './engine/deadline'
import { guardLetter, guardSend } from './engine/guard'
import { checkInput } from './engine/privacy'
import { baseModel, evaluate, train, type Example, type Model } from './engine/reader'
import { runRelay, type Run } from './engine/relay'
import { can, ROLE_NAME, type Action } from './engine/roles'
import type { AiLevel, AuditRow, CaseRecord, Label, Role, Sentence } from './engine/types'
import { neededLines, writeAppeal, writeLetter } from './engine/writer'
import { buildPacket } from './engine/fhir'
import { CLOSING, closingLine } from './engine/ondevice'

export type Lang = 'en' | 'es' | 'bn'
export interface CaseState {
  read?: boolean; hand: Record<number, Label>; added: { line_no: number; text: string; added: boolean }[]
  signedBy?: string; signedFor?: string; letter?: Sentence[]; letterApproved?: boolean; sent?: boolean; urgent?: boolean; attestedBy?: string
  appeal?: Sentence[]; appealKey?: number | null; appealSigned?: string; appealSent?: boolean; infoSent?: boolean; consent?: boolean; steps?: Run['steps']
}
export interface PlanAsk { plan: string; item: string; match: string; seen: string }
export interface ModelEvent { at: string; text: string; from: Label; to: Label; old: number; next: number; warningErrors: number; kept: boolean }
export interface State {
  v: 1; role: Role; lang: Lang; ai: AiLevel; limit: number; agentsOff: string[]; scenario: boolean
  ruleDecision: 'pending' | 'approved' | 'rejected'
  cases: Record<string, CaseState>; audit: AuditRow[]; extra: Example[]; modelLog: ModelEvent[]
  memory: { style: 'plain' | 'formal'; signer: string; asks: PlanAsk[]; patientLang: Record<string, Lang> }
  tour: { id: 'user' | 'admin'; step: number } | null; tick: number
}
const fresh = (): State => {
  let audit: AuditRow[] = []
  audit = appendRow(audit, { at: '2027-01-04T21:10:00.000Z', actor: 'Dr. Tomas Verrill (demo)', action: 'Attested urgent for PA-105', before: 'standard', after: 'urgent' })
  audit = appendRow(audit, { at: '2027-01-04T21:30:00.000Z', actor: 'Rosa, coordinator', action: 'Sent PA-105 (simulated)', before: 'draft', after: 'sent' })
  return { v: 1, role: 'coordinator', lang: 'en', ai: 'suggest', limit: 0.7, agentsOff: [], scenario: false, ruleDecision: 'pending', cases: {}, audit, extra: [], modelLog: [], memory: { style: 'plain', signer: '', asks: [{ plan: 'harbor', item: 'The X-ray result', match: 'x-?ray', seen: '2026-10-12' }, { plan: 'empire', item: 'The therapy dates', match: 'therapy|exercise', seen: '2026-12-30' }], patientLang: {} }, tour: null, tick: 0 }
}

/** The one storage interface. Postgres can replace this without touching a screen. */
export interface Repository { load(): State | null; save(s: State): void; clear(): void }
const KEY = 'firstpass.v1'
export let loadError = false
export const localRepo: Repository = {
  load() { try { const t = localStorage.getItem(KEY); if (!t) return null; const s = JSON.parse(t); if (s?.v !== 1 || !Array.isArray(s.audit)) throw new Error('bad state'); return { ...fresh(), ...s } } catch { loadError = true; return null } },
  save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage may be blocked; the page still works in memory */ } },
  clear() { try { localStorage.removeItem(KEY) } catch { /* same */ } },
}
const repo = localRepo
let state: State = repo.load() ?? fresh()
const subs = new Set<() => void>()
const set = (f: (s: State) => State) => { state = f(state); repo.save(state); subs.forEach((x) => x()) }
export const getState = () => state
export function useStore<T>(sel: (s: State) => T): T { const s = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => state); return sel(s) }

// ---- notices, shown and read out by screen readers ----
let notice = ''; const nsubs = new Set<() => void>(); let timer = 0
export const say = (t: string) => { notice = t; nsubs.forEach((x) => x()); clearTimeout(timer); timer = window.setTimeout(() => { notice = ''; nsubs.forEach((x) => x()) }, 5000) }
export const useNotice = () => useSyncExternalStore((cb) => { nsubs.add(cb); return () => nsubs.delete(cb) }, () => notice)

// ---- demo clock: starts at 10:00 and moves one second per action, so audit rows keep their order ----
const now = () => new Date(Date.parse(DEMO_NOW) + state.tick * 1000).toISOString()
const log = (s: State, actor: string, action: string, before = '', after = ''): State => ({ ...s, tick: s.tick + 1, audit: appendRow(s.audit, { at: now(), actor, action, before, after }) })
const patch = (s: State, id: string, p: Partial<CaseState>): State => ({ ...s, cases: { ...s.cases, [id]: { ...cs(s, id), ...p } } })
export const cs = (s: State, id: string): CaseState => s.cases[id] ?? { hand: {}, added: [] }

const DEMO_ROLE: Partial<Record<Action, Role>> = { sign: 'doctor', attest_urgent: 'doctor', approve_letter: 'doctor', approve_appeal: 'doctor', approve_rule: 'steward', change_ai: 'admin', view_audit: 'admin', manage_users: 'admin' }
/** Demo buttons act as the role named on them. The role used is what gets checked and logged. */
function actor(action: Action, rec?: CaseRecord): { role: Role; name: string } {
  const role = can(state.role, action) ? state.role : (DEMO_ROLE[action] ?? 'coordinator')
  if (!can(role, action)) throw new Error('not allowed')
  return { role, name: role === 'doctor' ? (rec?.doctor ?? 'Doctor (demo)') : `${ROLE_NAME[role]}${role === 'coordinator' ? '' : ' (demo)'}` }
}

// ---- model ----
let mKey = -1; let mdl: Model = baseModel()
export function model(): Model { if (mKey !== state.extra.length) { mKey = state.extra.length; mdl = state.extra.length ? train([...TRAINING, ...state.extra]) : baseModel() } return mdl }

// ---- cases ----
export function record(s: State, id: string): CaseRecord | null {
  const c = CASES.find((x) => x.id === id)
  if (!c) return null
  const k = cs(s, id)
  return { ...c, chart: [...c.chart, ...k.added], stage: k.sent ? 'sent' : k.infoSent ? 'sent' : c.stage, urgency: k.urgent ? 'urgent' : c.urgency, attested: k.attestedBy ? { by: k.attestedBy, at: DEMO_NOW } : c.attested, part2_consent: k.consent ?? c.part2_consent, lang: s.memory.patientLang[id] ?? c.lang }
}
const cutoff = '2026-01-05' // a plan's repeated requests are kept 12 months
const mem = (s: State, rec: CaseRecord) => ({ style: s.memory.style, signer: s.memory.signer || rec.doctor, extra: s.memory.asks.filter((a) => a.plan === rec.plan && a.seen >= cutoff).map((a) => a.match) })
const cache = new Map<string, { key: string; run: Run }>()
export function runCase(s: State, id: string): Run {
  const rec = record(s, id)!, k = cs(s, id)
  const key = JSON.stringify([k.hand, k.added, k.urgent, k.consent, s.ai, s.limit, s.agentsOff, s.scenario, s.extra.length, s.memory])
  const hit = cache.get(id)
  if (hit?.key === key) return hit.run
  const run = runRelay(rec, { model: model(), limit: s.limit, aiOff: s.ai === 'off', agentsOff: s.agentsOff, handLabels: k.hand, memory: mem(s, rec), scenario: s.scenario })
  cache.set(id, { key, run })
  return run
}
export const deadlineOf = (s: State, rec: CaseRecord): Deadline => decisionDeadline(planOf(rec.plan).type, CODES[rec.code].item, rec.urgency, rec.received_at, s.scenario)
export const appealOf = (rec: CaseRecord) => (rec.denial ? appealDeadline(planOf(rec.plan).type, rec.denial.notice_date) : null)
export type QStatus = 'ready' | 'gaps' | 'denied' | 'sent' | 'approved' | 'info' | 'recheck' | 'danger'
export const QNAME: Record<QStatus, string> = { ready: 'Ready to sign', gaps: 'Has gaps', denied: 'Denied: appeal', sent: 'Sent, waiting', approved: 'Approved', info: 'Plan asked for more', recheck: 'Check again', danger: 'Call the doctor now' }
export function qstatus(s: State, id: string): QStatus {
  const r = record(s, id)!
  if (r.stage === 'sent') return 'sent'
  if (r.stage === 'approved') return 'approved'
  if (r.stage === 'denied') return cs(s, id).appealSent ? 'sent' : 'denied'
  if (r.stage === 'info_requested') return 'info'
  if (r.stage === 'recheck') return 'recheck'
  const run = runCase(s, id)
  if (run.warnings.length) return 'danger'
  return run.total > 0 && run.met === run.total ? 'ready' : 'gaps'
}
export const attachments = (s: State, id: string) => { const r = record(s, id)!, run = runCase(s, id); return neededLines(run.findings, run.lines, mem(s, r).extra) }
/** What the doctor confirmed. If the findings change later, the signature no longer counts. */
const findingsKey = (run: Run) => run.findings.map((f) => `${f.criterion_id}:${f.result}:${f.lines.join(',')}:${f.amount ?? ''}`).join('|')
export const signedOk = (s: State, id: string) => { const k = cs(s, id); return !!k.signedBy && k.signedFor === findingsKey(runCase(s, id)) }
/** Everything that keeps Send locked, in plain words. */
export function sendBlocks(s: State, id: string): string[] {
  const r = record(s, id)!, k = cs(s, id), run = runCase(s, id), out: string[] = []
  if (!k.read) out.push('Read the chart first')
  if (run.warnings.length) out.push('A warning sign is present: call the doctor now')
  if (!run.policy) out.push("I don't have a rule for this plan. A person must check")
  if (run.met < run.total) out.push(`${run.total - run.met} of ${run.total} criteria are not met yet`)
  const words = run.lines.filter((l) => l.warning_words)
  if (words.length) out.push(`${words.map((l) => 'L' + l.line_no).join(', ')} has warning words. A person must check the label first`)
  if (!signedOk(s, id)) out.push(k.signedBy ? 'The findings changed after the doctor signed. Sign again' : 'A doctor has not signed')
  const g = { record: r, lines: run.lines, findings: run.findings }
  const allowed = attachments(s, id)
  for (const i of guardSend(g, { urgency: r.urgency, attested: !!r.attested, code: r.code, attached: allowed, allowed, consent: !!r.part2_consent })) out.push(i.text)
  return out
}

/** With the Writer turned off, people write the clinical sentences. */
const byHand = (text: Sentence[]) => (state.agentsOff.includes('Writer') ? text.filter((x) => x.kind === 'admin') : text)
const stepsJson = (id: string, rule: string, t0: number, text: Sentence[], blocked: unknown[]) => { const ms = Math.round((performance.now() - t0) * 10) / 10; const row = (agent: string, output: unknown) => ({ agent, input_id: id, output, confidence: null, rule_ids: [rule], ms, approved_by: null }); return JSON.stringify([row('Writer', { sentences: text.length, lines: text.flatMap((x) => (x.line_no ? [x.line_no] : [])), mode: state.agentsOff.includes('Writer') ? 'by hand' : 'template' }), row('Guard', { blocked })]) }

export const act = {
  reset() { repo.clear(); cache.clear(); const { lang } = state; state = { ...fresh(), lang }; repo.save(state); subs.forEach((x) => x()); say('Demo reset. All sample data is back.') },
  role(role: Role) { set((s) => ({ ...s, role })) },
  lang(lang: Lang) { set((s) => ({ ...s, lang })) },
  tour(tour: State['tour']) { set((s) => ({ ...s, tour, role: tour && tour.step === 0 ? (tour.id === 'user' ? 'coordinator' : 'steward') : s.role })) },
  read(id: string, quiet = false) {
    const a = actor('read_chart'); const run = runCase(state, id)
    set((s) => log(patch(s, id, { read: true, steps: run.steps }), `Relay for ${a.name}`, `Read the chart of ${id}`, '', JSON.stringify(run.steps.map((x) => ({ agent: x.agent, input_id: x.input_id, output: x.output, confidence: x.confidence, rule_ids: x.rule_ids, ms: x.ms, approved_by: x.approved_by })))))
    if (!quiet) say(run.total ? `${run.met} of ${run.total} met` : "I don't have a rule for this plan")
  },
  ensureRead(id: string) { if (!cs(state, id).read) { act.read(id, true); return true } return false },
  label(id: string, line_no: number, to: Label) {
    const a = actor('correct_label'); const run = runCase(state, id); const l = run.lines.find((x) => x.line_no === line_no)!
    if (l.label === to && !l.needs_review) return
    const from = l.label
    set((s) => log(patch(s, id, { hand: { ...cs(s, id).hand, [line_no]: to }, signedBy: undefined, letter: undefined, letterApproved: false, read: true }), a.name, `Corrected label on ${id} L${line_no}`, from, to))
    if (state.ai === 'off' || from === to) return
    const old = evaluate(model()), nextModel = train([...TRAINING, ...state.extra, { text: l.text, label: to }]), nw = evaluate(nextModel)
    const kept = nw.correct >= old.correct && nw.warningErrors === 0
    set((s) => log({ ...s, extra: kept ? [...s.extra, { text: l.text, label: to }] : s.extra, modelLog: [...s.modelLog, { at: now(), text: l.text, from, to, old: old.correct, next: nw.correct, warningErrors: nw.warningErrors, kept }] }, 'Reader training loop', kept ? 'Kept the retrained model' : 'Rejected the retrained model', `${old.correct}/40`, `${nw.correct}/40, ${nw.warningErrors} false warnings`))
    say(`Label corrected. Retrained: ${old.correct}/40 before, ${nw.correct}/40 after. ${kept ? 'New model kept.' : 'Old model kept.'}`)
  },
  confirmLine(id: string, line_no: number) { const l = runCase(state, id).lines.find((x) => x.line_no === line_no)!; const a = actor('correct_label'); set((s) => log(patch(s, id, { hand: { ...cs(s, id).hand, [line_no]: l.label } }), a.name, `Confirmed label on ${id} L${line_no}`, 'needs review', l.label)) },
  addLine(id: string, text: string): string {
    const c = checkInput(text)
    if (!c.ok) { set((s) => log(s, actor('read_chart').name, `Blocked pasted text on ${id}`, '', 'privacy or length check')); return c.reason }
    const n = record(state, id)!.chart.length + 1
    set((s) => log(patch(s, id, { added: [...cs(s, id).added, { line_no: n, text: text.trim(), added: true }], signedBy: undefined, letter: undefined, letterApproved: false }), actor('read_chart').name, `Added chart line L${n} to ${id}`, '', text.trim()))
    say(`Added as L${n}. The criteria were checked again.`)
    return ''
  },
  sign(id: string, as?: Role): boolean {
    const rec = record(state, id)!
    if (as && !can(as, 'sign')) { set((s) => log(s, `${ROLE_NAME[as]}`, `Tried to sign ${id}`, '', 'Denied: this role cannot sign')); return false }
    const a = actor('sign', rec), did = act.ensureRead(id), run = runCase(state, id)
    set((s) => { const steps = (cs(s, id).steps ?? []).map((x) => ({ ...x, approved_by: a.name })); return log(patch(s, id, { signedBy: a.name, signedFor: findingsKey(run), steps }), a.name, `Signed ${id} and confirmed its findings`, 'unsigned', 'signed') })
    say(`${did ? `I read the chart first: ${run.met} of ${run.total} met. ` : ''}Signed by ${a.name}. This confirms the findings shown.`)
    return true
  },
  attest(id: string) { const rec = record(state, id)!, a = actor('attest_urgent', rec); set((s) => log(patch(s, id, { attestedBy: a.name }), a.name, `Attested that waiting could seriously harm ${rec.alias}`, 'not attested', 'attested')); say('Attested. Urgent is unlocked.') },
  urgent(id: string, urgent: boolean) { if (urgent && !record(state, id)!.attested) return; set((s) => log(patch(s, id, { urgent }), actor('read_chart').name, `Set ${id} to ${urgent ? 'urgent' : 'standard'}`, urgent ? 'standard' : 'urgent', urgent ? 'urgent' : 'standard')) },
  consent(id: string, consent: boolean) { set((s) => log(patch(s, id, { consent }), actor('read_chart').name, `Part 2 consent on file for ${id}`, String(!consent), String(consent))) },
  send(id: string): string[] {
    act.ensureRead(id)
    const b = sendBlocks(state, id); if (b.length) { set((s) => log(s, 'Guard', `Blocked sending ${id}`, '', b.join('; '))); return b }
    const a = actor('send'), rec = record(state, id)!, d = deadlineOf(state, rec)
    set((s) => log(patch(s, id, { sent: true }), a.name, `Sent ${id} (simulated)`, 'signed', `${d.due_at ? `due ${d.label} (${d.rule_id})` : 'no deadline rule: ask the plan'}; lines ${attachments(s, id).map((n) => 'L' + n).join(' ')}`))
    say(`Sent (simulated). Nothing left this browser. ${d.due_at ? `Due ${d.label}.` : 'I have no deadline rule for this plan: ask the plan for the date.'}`)
    return []
  },
  letter(id: string) { const did = act.ensureRead(id); const r = record(state, id)!, run = runCase(state, id); if (!run.policy) return did; const t0 = performance.now(), g = { record: r, lines: run.lines, findings: run.findings }; const text = byHand(writeLetter(r, run.policy, run.lines, run.findings, mem(state, r))); const rec = stepsJson(id, run.policy.id, t0, text, guardLetter(text, g)); set((s) => log(patch(s, id, { letter: text, letterApproved: false }), `Writer for ${actor('edit_letter').name}`, `Created letter for ${id}`, '', rec)); void act.polish(id); return did },
  async polish(id: string) { const c = await closingLine(); if (c.mode === 'template') return; set((s) => { const l = cs(s, id).letter; return l && !cs(s, id).letterApproved ? log(patch(s, id, { letter: l.map((x) => (x.text === CLOSING ? { ...x, text: c.text } : x)) }), 'Writer', `On-device model reworded the closing line for ${id}`, CLOSING, c.text) : s }) },
  addSentence(id: string, text: string): string { const c = checkInput(text); if (!c.ok) return c.reason; set((s) => { const l = cs(s, id).letter ?? []; const n = +(text.match(/\[L(\d+)\]\s*$/)?.[1] ?? 0) || null; return log(patch(s, id, { letterApproved: false, letter: [...l.slice(0, -1), { text, kind: 'clinical', line_no: n, case_id: id, user_added: true }, ...l.slice(-1)] }), actor('edit_letter').name, `Added a sentence to the letter for ${id}`, '', text) }); return '' },
  dropSentence(id: string, i: number) { set((s) => log(patch(s, id, { letterApproved: false, letter: cs(s, id).letter!.filter((_, j) => j !== i) }), actor('edit_letter').name, `Removed a sentence from the letter for ${id}`)) },
  approveLetter(id: string) { const r = record(state, id)!, a = actor('approve_letter', r); set((s) => log(patch(s, id, { letterApproved: true }), a.name, `Approved the letter for ${id}`, 'draft', 'approved')); say(`Letter approved by ${a.name}.`) },
  appeal(id: string) { const did = act.ensureRead(id), t0 = performance.now(); const r = record(state, id)!, run = runCase(state, id), d = appealOf(r)!; const w = writeAppeal(r, run.policy!, run.lines, run.findings, d.label, d.rule_id ?? 'no rule', mem(state, r).signer), text = byHand(w.sentences), rec = stepsJson(id, d.rule_id ?? 'no rule', t0, text, guardLetter(text, { record: r, lines: run.lines, findings: run.findings })); set((s) => log(patch(s, id, { appeal: text, appealKey: w.key }), `Writer for ${actor('build_appeal').name}`, `Built appeal draft for ${id}, due ${d.label}`, 'denied', rec)); return did },
  approveAppeal(id: string) { const r = record(state, id)!, a = actor('approve_appeal', r); set((s) => log(patch(s, id, { appealSigned: a.name, appealSent: true }), a.name, `Signed and sent the appeal for ${id} (simulated)`, 'draft', 'sent')); say('Appeal signed and sent (simulated).') },
  answerInfo(id: string) { const r = record(state, id)!; set((s) => log({ ...patch(s, id, { infoSent: true }), memory: { ...s.memory, asks: s.memory.asks.map((x) => (x.plan === r.plan && r.info!.item.toLowerCase().includes(x.item.toLowerCase().replace(/^the /, '')) ? { ...x, seen: localDate(DEMO_NOW) } : x)) } }, actor('send').name, `Sent only the requested item for ${id} (simulated)`, r.info!.item, `L${r.info!.line_no}`)); say('Sent only the item the plan asked for (simulated).') },
  rule(decision: 'approved' | 'rejected' | 'pending') { const a = actor('approve_rule'); set((s) => log({ ...s, ruleDecision: decision, scenario: decision === 'approved' }, a.name, decision === 'approved' ? 'Approved R-DRUG-PROP as a scenario' : decision === 'rejected' ? 'Rejected R-DRUG-PROP' : 'Ended the R-DRUG-PROP scenario', s.ruleDecision, decision)); say(decision === 'approved' ? 'Scenario is on. PA-105 is now due Tue 5 Jan 16:30.' : 'The rule in force is used.') },
  ai(ai: AiLevel) { const a = actor('change_ai'); set((s) => log({ ...s, ai }, a.name, 'Changed AI level', s.ai, ai)) },
  limit(limit: number) { const a = actor('change_ai'); set((s) => log({ ...s, limit }, a.name, 'Changed the confidence limit', String(s.limit), String(limit))) },
  agent(name: string) { const a = actor('change_ai'); set((s) => { const off = s.agentsOff.includes(name); return log({ ...s, agentsOff: off ? s.agentsOff.filter((x) => x !== name) : [...s.agentsOff, name] }, a.name, `Turned ${name} ${off ? 'on' : 'off'}`, off ? 'off' : 'on', off ? 'on' : 'off') }) },
  memory(m: Partial<State['memory']>) { set((s) => log({ ...s, memory: { ...s.memory, ...m } }, actor('edit_memory').name, 'Edited clinic memory', '', Object.keys(m).join(', '))) },
  patientLang(id: string, l: Lang) { set((s) => ({ ...s, memory: { ...s.memory, patientLang: { ...s.memory.patientLang, [id]: l } } })) },
  exported() { set((s) => log(s, ROLE_NAME[s.role], 'Exported demo data')) },
}
export const packetOf = (s: State, id: string) => { const r = record(s, id)!, k = cs(s, id), run = runCase(s, id); const ok = k.letterApproved && k.letter && !guardLetter(k.letter, { record: r, lines: run.lines, findings: run.findings }).length; return buildPacket(r, run.lines, attachments(s, id), k.signedBy ?? r.doctor, deadlineOf(s, r).due_at, ok ? k.letter!.map((x) => x.text) : null) }
export const codeStatus = (id: string) => `FP-${id.slice(3)}`
export function useCase(id: string) { const s = useStore((x) => x); return useMemo(() => { const r = record(s, id); return r ? { s, rec: r, k: cs(s, id), run: runCase(s, id), due: deadlineOf(s, r) } : null }, [s, id]) }
export const clockLabel = `${fmtDate(localDate(DEMO_NOW))}, 10:00`
/** The one date each case is waiting on, used to sort the queue. */
export function clockFor(s: State, id: string): { at: string | null; label: string; what: string; rule: string | null; scenario: boolean } {
  const r = record(s, id)!, q = qstatus(s, id)
  if (q === 'approved') return { at: null, label: 'Done', what: 'No deadline', rule: null, scenario: false }
  if (q === 'denied') { const a = appealOf(r)!; return { at: a.due_at, label: a.label, what: 'Appeal by', rule: a.rule_id, scenario: false } }
  if (q === 'info') return { at: localToUtc(r.info!.answer_by, '23:59'), label: fmtDate(r.info!.answer_by), what: 'Answer the plan by', rule: null, scenario: false }
  if (q === 'recheck') return { at: localToUtc(r.approval!.ends, '23:59'), label: fmtDate(r.approval!.ends), what: 'Approval ends', rule: null, scenario: false }
  if (r.stage === 'denied') return { at: null, label: 'Appeal sent', what: 'Waiting for the plan', rule: null, scenario: false }
  const d = deadlineOf(s, r)
  return { at: d.due_at, label: d.label, what: !d.due_at ? 'No deadline date:' : q === 'sent' ? 'Plan must answer by' : 'If sent today, answer by', rule: d.rule_id, scenario: d.status === 'scenario' }
}
export const queue = (s: State) => CASES.map((c) => ({ rec: record(s, c.id)!, q: qstatus(s, c.id), c: clockFor(s, c.id) })).sort((a, b) => (a.c.at ?? '9').localeCompare(b.c.at ?? '9') || a.rec.id.localeCompare(b.rec.id))
export function timeLeft(at: string | null): string {
  if (!at) return ''
  const h = Math.floor((Date.parse(at) - Date.parse(DEMO_NOW)) / 3600000)
  return h < 0 ? 'Past due' : h < 48 ? `${h} hours left` : `${Math.floor(h / 24)} days left`
}
