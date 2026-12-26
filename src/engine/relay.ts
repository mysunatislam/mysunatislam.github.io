import { CODES, planOf, policyFor } from '../data/policies'
import { DEMO_NOW, localDate } from './dates'
import { decisionDeadline } from './deadline'
import { checkCriterion, checkPolicy, findGaps, metCount, unsourcedCriteria, warningSigns } from './clerk'
import { guardLetter } from './guard'
import { LABELS, readLine, relabel, type Model } from './reader'
import type { CaseRecord, Finding, Gap, LabelledLine, Label, Policy, Sentence, Step } from './types'
import { writeLetter, type WriterMemory } from './writer'

export const MAX_STEPS = 6
export const STEP_MS = 3000
export interface Run { lines: LabelledLine[]; findings: Finding[]; gaps: Gap[]; steps: Step[]; policy: Policy | null; met: number; total: number; warnings: LabelledLine[]; ignored: LabelledLine[]; unsourced: string[]; needsPerson: string | null }
export interface RunOptions { model: Model; limit: number; aiOff: boolean; agentsOff: string[]; handLabels: Record<number, Label>; memory: WriterMemory; scenario: boolean }

export const validLines = (x: unknown): x is LabelledLine[] => Array.isArray(x) && x.every((l) => LABELS.includes(l.label) && ['present', 'absent', 'possible', 'past'].includes(l.polarity) && typeof l.confidence === 'number' && Array.isArray(l.dates) && Number.isInteger(l.line_no))
/** A "met" result without a real chart line is refused here. */
export const validFindings = (x: unknown, lines: LabelledLine[]): x is Finding[] => Array.isArray(x) && x.every((f) => ['met', 'not_met', 'not_found'].includes(f.result) && (f.result !== 'met' || (f.line_no !== null && lines.some((l) => l.line_no === f.line_no))))
const validSentences = (x: unknown): x is Sentence[] => Array.isArray(x) && x.every((s) => typeof s.text === 'string' && (s.kind === 'admin' || s.kind === 'clinical'))

/** Relay: passes one typed case object along. One retry, then the fallback, then a person. */
export function runRelay(rec: CaseRecord, o: RunOptions): Run {
  const steps: Step[] = []
  let needsPerson: string | null = null
  const today = localDate(DEMO_NOW)
  const step = <T,>(agent: string, fn: () => T, ok: (x: T) => boolean, fallback: T, meta: (x: T) => Partial<Step>): T => {
    if (steps.length >= MAX_STEPS) { needsPerson = 'Step limit reached'; return fallback }
    const t0 = performance.now()
    let out = fallback, good = false
    for (let i = 0; i < 2 && !good; i++) { try { const x = fn(); if (ok(x)) { out = x; good = true } } catch { /* retry once, then the fallback */ } }
    const ms = Math.round((performance.now() - t0) * 10) / 10
    if (!good || ms > STEP_MS) needsPerson = `${agent}: needs review`
    steps.push({ agent, input_id: rec.id, output: null, confidence: null, rule_ids: [], ms, approved_by: null, ...meta(out) })
    return out
  }
  const off = (a: string) => o.agentsOff.includes(a)
  const blank = (): LabelledLine[] => rec.chart.map((l) => ({ ...relabel({ ...readLine(o.model, l, o.limit) }, 'other'), confidence: 0, needs_review: true, by_hand: false, warning_present: false }))
  const lines = step('Reader', () => {
    const base = o.aiOff || off('Reader') ? blank() : rec.chart.map((l) => readLine(o.model, l, o.limit))
    return base.map((l) => (o.handLabels[l.line_no] && !l.ignored_instruction ? relabel(l, o.handLabels[l.line_no]) : l))
  }, validLines, blank(), (x) => ({ output: x.map((l) => ({ line_no: l.line_no, label: l.label, polarity: l.polarity, dates: l.dates, confidence: l.confidence, evidence_words: l.evidence_words })), confidence: Math.min(...x.map((l) => l.confidence)) }))

  const policy = policyFor(rec.plan, rec.code)
  if (!policy) needsPerson = "I don't have a rule for this plan"
  const findings = step('Criteria Clerk', () => (policy ? checkPolicy(policy, lines, today) : []), (x) => validFindings(x, lines), policy ? policy.criteria.map((c) => checkCriterion(c, [], today)) : [], (x) => ({ output: x, rule_ids: policy ? [policy.id] : [] }))
  const gaps = step('Gap Finder', () => (policy && !off('Gap Finder') ? findGaps(policy, findings) : []), Array.isArray, [], (x) => ({ output: x }))
  step('Deadline Keeper', () => decisionDeadline(planOf(rec.plan).type, CODES[rec.code].item, rec.urgency, rec.received_at, o.scenario), (d) => !!d.label, decisionDeadline(planOf(rec.plan).type, CODES[rec.code].item, rec.urgency, rec.received_at), (d) => ({ output: { due_at: d.due_at, rule_id: d.rule_id, status: d.status }, rule_ids: d.rule_id ? [d.rule_id] : [] }))
  const draft = step('Writer', () => (policy && !off('Writer') ? writeLetter(rec, policy, lines, findings, o.memory) : []), validSentences, [], (x) => ({ output: { sentences: x.length, mode: 'template' } }))
  step('Guard', () => guardLetter(draft, { record: rec, lines, findings }), Array.isArray, [{ code: 'guard_failed', text: 'Guard did not finish', index: null }], (x) => ({ output: { blocked: x } }))
  return { lines, findings, gaps, steps, policy, met: metCount(findings), total: findings.length, warnings: warningSigns(lines), ignored: lines.filter((l) => l.ignored_instruction), unsourced: policy ? unsourcedCriteria(policy, planOf(rec.plan).type).map((c) => c.text) : [], needsPerson }
}
