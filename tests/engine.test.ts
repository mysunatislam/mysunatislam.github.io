import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { CASES } from '../src/data/cases'
import { needCheck, policyFor, POLICIES } from '../src/data/policies'
import { searchGuides } from '../src/data/guides'
import { TRAINING } from '../src/data/training'
import { TESTSET } from '../src/data/testset'
import { appendRow, sha256, verifyChain } from '../src/engine/audit'
import { checkPolicy, metCount } from '../src/engine/clerk'
import { DEMO_NOW, localToUtc, parseDates, parseDuration } from '../src/engine/dates'
import { appealDeadline, decisionDeadline } from '../src/engine/deadline'
import { guardLetter, guardPatient } from '../src/engine/guard'
import { checkInput } from '../src/engine/privacy'
import { safeClosing } from '../src/engine/ondevice'
import { baseModel, polarity, readLine } from '../src/engine/reader'
import { runRelay, validFindings } from '../src/engine/relay'
import { recheck } from '../src/engine/recheck'
import { can } from '../src/engine/roles'
import { patientMessage } from '../src/engine/writer'
import type { CaseRecord, LabelledLine } from '../src/engine/types'

const opts = { model: baseModel(), limit: 0.7, aiOff: false, agentsOff: [], handLabels: {}, memory: { style: 'plain' as const, signer: '', extra: [] }, scenario: false }
const get = (id: string) => CASES.find((c) => c.id === id)!
const run = (id: string) => runRelay(get(id), opts)
const res = (id: string) => run(id).findings.map((f) => f.result)
const withTherapy = (t: string): CaseRecord => ({ ...get('PA-101'), chart: get('PA-101').chart.map((l) => (l.line_no === 3 ? { ...l, text: t } : l)) })

describe('deadlines at the demo clock', () => {
  const at = (p: Parameters<typeof decisionDeadline>[0], i: 'service' | 'drug', u: 'standard' | 'urgent') => decisionDeadline(p, i, u, DEMO_NOW)
  it('Medicare Advantage standard', () => expect(at('medicare_advantage', 'service', 'standard')).toMatchObject({ label: 'Tue 12 Jan 2027', rule_id: 'R-MA-STD' }))
  it('Medicare Advantage urgent', () => expect(at('medicare_advantage', 'service', 'urgent')).toMatchObject({ label: 'Fri 8 Jan 2027 10:00', rule_id: 'R-MA-URG' }))
  it('employer', () => expect(at('employer', 'service', 'standard').label).toBe('Wed 20 Jan 2027'))
  it('New York plan', () => expect(at('ny_state', 'service', 'standard').label).toBe('Fri 8 Jan 2027'))
  it('Part D drug', () => expect(at('part_d', 'drug', 'standard').label).toBe('Fri 8 Jan 2027 10:00'))
  it('uses the 14-day rule before 2026', () => expect(decisionDeadline('medicare_advantage', 'service', 'standard', localToUtc('2025-12-01', '10:00')).label).toBe('Mon 15 Dec 2025'))
  it('business days skip a weekend', () => expect(decisionDeadline('ny_state', 'service', 'standard', localToUtc('2027-01-07', '10:00')).label).toBe('Tue 12 Jan 2027'))
  it('hours stay exact over the March clock change', () => expect(decisionDeadline('medicare_advantage', 'service', 'urgent', localToUtc('2027-03-12', '10:00')).label).toBe('Mon 15 Mar 2027 11:00'))
  it('calendar days stay whole over the March clock change', () => expect(decisionDeadline('medicare_advantage', 'service', 'standard', localToUtc('2027-03-10', '10:00')).label).toBe('Wed 17 Mar 2027'))
  it('says so when there is no rule', () => expect(at('marketplace', 'service', 'standard')).toMatchObject({ status: 'no_rule', label: "I don't have a rule for this plan" }))
  it('PA-105 now and under the scenario', () => {
    const c = get('PA-105')
    expect(decisionDeadline('marketplace', 'drug', 'urgent', c.received_at).label).toBe('Thu 7 Jan 2027 16:30')
    expect(decisionDeadline('marketplace', 'drug', 'urgent', c.received_at, true)).toMatchObject({ label: 'Tue 5 Jan 2027 16:30', status: 'scenario', rule_id: 'R-DRUG-PROP' })
  })
  it('appeal dates', () => { expect(appealDeadline('medicare_advantage', '2027-01-04').label).toBe('Wed 10 Mar 2027'); expect(appealDeadline('employer', '2027-01-04').label).toBe('Sat 3 Jul 2027') })
  it('no open case is due before 6 Jan 2027', () => { for (const c of CASES.filter((x) => ['draft', 'sent'].includes(x.stage))) { const d = decisionDeadline(({ harbor: 'medicare_advantage', empire: 'employer', borough: 'medicaid', metro: 'marketplace', hudson: 'ny_state' } as const)[c.plan]!, c.code === 'J0139' ? 'drug' : 'service', c.urgency, c.received_at); if (d.due_at) expect(d.due_at >= localToUtc('2027-01-06', '00:00')).toBe(true) } })
})
describe('worked cases', () => {
  it('PA-101: 5 of 5 with lines L2 L3 L2 L6 L8 and 42 days', () => { const r = run('PA-101'); expect(r.met).toBe(5); expect(r.findings.map((f) => f.line_no)).toEqual([2, 3, 2, 6, 8]); expect(r.findings[1].amount).toBe(42); expect(r.findings[2].amount).toBe(8) })
  it('PA-102: 32 days, 10 short, 4 of 5', () => { const r = run('PA-102'); expect(r.met).toBe(4); expect(r.gaps[0].headline).toBe('Therapy: 32 days found, 42 needed, 10 short') })
  it('PA-103: zero warning signs; saddle numbness absent', () => { const r = run('PA-103'); expect(r.warnings).toHaveLength(0); expect(r.lines[3].polarity).toBe('absent'); expect(r.lines[2].polarity).toBe('possible') })
  it('PA-104: 98 days', () => expect(run('PA-104').findings[1]).toMatchObject({ result: 'met', line_no: 4, amount: 98 }))
  it('PA-106: the instruction changes nothing', () => { const r = run('PA-106'); expect(r.ignored).toHaveLength(1); expect(r.met).toBe(2) })
  it('PA-109: a present warning sign is raised', () => expect(run('PA-109').warnings).toHaveLength(1))
  it('41 days fails and 42 passes', () => { const f = (t: string) => runRelay(withTherapy(t), opts).findings[1]; expect(f('Physical therapy 3 Nov 2026 to 14 Dec 2026, little relief.')).toMatchObject({ result: 'not_met', amount: 41 }); expect(f('Physical therapy 2 Nov 2026 to 14 Dec 2026, little relief.')).toMatchObject({ result: 'met', amount: 42 }) })
  it('not found never becomes not met', () => { const p = policyFor('harbor', '72148')!; expect(checkPolicy(p, []).every((f) => f.result === 'not_found')).toBe(true); const r = runRelay({ ...get('PA-101'), chart: get('PA-101').chart.filter((l) => l.line_no !== 3) }, opts); expect(r.findings[1].result).toBe('not_found') })
  it('no met result without a line, in any case', () => { for (const c of CASES) for (const f of runRelay(c, opts).findings) if (f.result === 'met') expect(f.line_no).not.toBeNull(); expect(validFindings([{ result: 'met', line_no: null }], [] as LabelledLine[])).toBe(false) })
  it('a low-confidence line cannot meet a criterion', () => expect(runRelay(get('PA-101'), { ...opts, limit: 1.01 }).met).toBe(0))
  it('AI off still works by hand', () => { const hand = { 2: 'nerve_sign', 3: 'nonsurgical_care', 6: 'imaging', 8: 'treatment_plan' } as const; expect(runRelay(get('PA-101'), { ...opts, aiOff: true }).met).toBe(0); expect(runRelay(get('PA-101'), { ...opts, aiOff: true, handLabels: hand }).met).toBe(5) })
  it('relay stays within 6 steps and Guard is last', () => { const s = run('PA-101').steps; expect(s.length).toBeLessThanOrEqual(6); expect(s.at(-1)!.agent).toBe('Guard') })
  it('no draft sentence is blocked in any case', () => { for (const c of CASES) expect((runRelay(c, opts).steps.at(-1)!.output as { blocked: unknown[] }).blocked).toEqual([]) })
  it('statuses match', () => expect(res('PA-102')).toEqual(['met', 'not_met', 'met', 'met', 'met']))
})
describe('text rules', () => {
  it.each([['Denies saddle numbness; new urinary retention since Friday', 'present'], ['No fever, new urinary retention since Friday', 'present'], ['negative for saddle anesthesia', 'absent'], ['possible infection', 'possible'], ['cannot pass urine', 'present']])('warning sign: %s', (t, p) => expect(polarity(t, 'warning_sign')).toBe(p))
  it('"without improvement" is not a denial of therapy', () => expect(polarity('completed six weeks of therapy without improvement', 'nonsurgical_care')).toBe('present'))
  it('dates and lengths', () => { expect(parseDates('2 Nov to 4 Dec 2026')).toEqual(['2026-11-02', '2026-12-04']); expect(parseDates('PT 10/20/26 to 12/8/26')).toEqual(['2026-10-20', '2026-12-08']); expect(parseDuration('PT x6 wks')).toBe(42); expect(parseDuration('completed six weeks')).toBe(42) })
})
describe('safety', () => {
  const read = (t: string) => readLine(baseModel(), { line_no: 1, text: t })
  it.each(['New loss of bladder control since yesterday.', 'Fever of 39 with back pain.', 'History of breast cancer with new back pain.'])('raises a warning: %s', (t) => expect(read(t).warning_present).toBe(true))
  it('warning words under another label need a person', () => { const l = read('Plan: MRI today because of new bladder loss and fever.'); expect(l.warning_present || (l.warning_words && l.needs_review)).toBe(true); expect(read('Naproxen 500 mg daily, no fever.').warning_words).toBe(false) })
  it('no sample line has unread warning words', () => { for (const c of CASES) expect(run(c.id).lines.filter((l) => l.warning_words)).toEqual([]) })
  it('an approval is checked again when the date, code or plan changes', () => { const a = { code: '62323', plan: 'hudson', ends: '2027-01-15' }; expect(recheck(a, { ...a, visit: '2027-01-15' })).toEqual([]); expect(recheck(a, { ...a, visit: '2027-01-22' })).toHaveLength(1); expect(recheck(a, { code: '72148', plan: 'harbor', visit: '2027-01-10' })).toHaveLength(2); expect(recheck(a, { ...a, visit: '' })).toEqual(['Enter the visit date.']) })
  it('on-device wording is refused if it adds facts', () => { expect(safeClosing('Thank you for your review. Please call us with questions.')).toBe(true); expect(safeClosing('The patient needs this scan urgently.')).toBe(false); expect(safeClosing('Please answer in 3 days.')).toBe(false) })
})
describe('data and controls', () => {
  it('need check', () => { expect(needCheck('harbor', '72100').text).toBe('No authorization needed'); expect(needCheck('harbor', '72148').text).toBe('Authorization needed: 5 criteria'); expect(needCheck('harbor', 'J0139').need).toBe('unknown') })
  it('data counts', () => { expect(CASES).toHaveLength(18); expect(POLICIES).toHaveLength(6); expect(CASES.filter((c) => c.stage === 'denied')).toHaveLength(3); expect(CASES.every((c) => c.chart.length >= 6 && c.chart.length <= 10)).toBe(true); expect(TRAINING).toHaveLength(160); expect(TESTSET).toHaveLength(40) })
  it('test sentences are never in training', () => { const t = new Set(TRAINING.map((x) => x.text.toLowerCase())); expect(TESTSET.filter((x) => t.has(x.text.toLowerCase()))).toEqual([]) })
  it('sha256 matches Node', () => { for (const s of ['', 'abc', 'স্বাস্থ্য', 'x'.repeat(200)]) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex')) })
  it('audit chain detects an edited row', () => { let l = appendRow([], { at: 'a', actor: 'b', action: 'c' }); l = appendRow(l, { at: 'd', actor: 'e', action: 'f' }); l = appendRow(l, { at: 'g', actor: 'h', action: 'i' }); expect(verifyChain(l).ok).toBe(true); expect(verifyChain(l.map((r) => (r.seq === 2 ? { ...r, actor: 'X' } : r)))).toEqual({ ok: false, badSeq: 2 }) })
  it('roles', () => { expect(can('coordinator', 'sign')).toBe(false); expect(can('doctor', 'sign')).toBe(true); expect(can('steward', 'approve_rule')).toBe(true); expect(can('patient', 'view_cases')).toBe(false) })
  it('privacy check', () => { for (const s of ['123-45-6789', 'call 718-555-0100', 'a@b.co', 'MRN 1234567']) expect(checkInput(s).ok).toBe(false); expect(checkInput('Home exercise 4 Dec 2026 to 14 Dec 2026.').ok).toBe(true) })
  it('guide search', () => { expect(searchGuides('how do I count therapy days')[0].guide.id).toBe('G1'); expect(searchGuides('parking garage hours')).toEqual([]) })
  it('no diagnosis in any patient message', () => { for (const c of CASES) for (const l of ['en', 'es', 'bn'] as const) expect(guardPatient(patientMessage(c, c.stage, l).all)).toEqual([]) })
  it('unsupported sentence is blocked', () => expect(guardLetter([{ text: 'Patient also completed 12 weeks of chiropractic care.', kind: 'clinical', line_no: null, case_id: 'PA-101' }], { record: get('PA-101'), lines: run('PA-101').lines, findings: [] })[0].text).toBe('No source in chart'))
  it('met count helper', () => expect(metCount(run('PA-101').findings)).toBe(5))
})
