import { RULES } from '../data/rules'
import { addBusinessDays, addDays, fmtDate, fmtStamp, localDate, localToUtc } from './dates'
import type { Item, PlanType, Rule, Urgency } from './types'

export interface Deadline { due_at: string | null; rule_id: string | null; status: 'in_force' | 'scenario' | 'no_rule'; label: string; rule: Rule | null }
export const NO_RULE = "I don't have a rule for this plan"

/** Pick the rule by plan type, item, urgency and date received. Proposed rules need an approved scenario. */
export function resolveRule(kind: Rule['kind'], planType: PlanType, item: Item, urgency: Urgency, onDate: string, scenario = false, rules = RULES): Rule | null {
  const ok = (r: Rule) => r.kind === kind && r.planTypes.includes(planType) && (r.item === 'any' || r.item === item) && (r.urgency === 'any' || r.urgency === urgency) && r.from <= onDate && (!r.to || onDate <= r.to)
  if (scenario) {
    const p = rules.find((r) => r.status === 'proposed' && ok(r))
    if (p) return p
  }
  return rules.find((r) => r.status === 'in_force' && ok(r)) ?? null
}
/** Day-based deadlines run to the end of the last local day; hour-based ones run on the exact clock. */
export function applyRule(r: Rule, startIso: string): string {
  if (r.unit === 'hours') return new Date(Date.parse(startIso) + r.value * 3600000).toISOString()
  const start = localDate(startIso)
  const day = r.unit === 'business_days' ? addBusinessDays(start, r.value) : addDays(start, r.value)
  return localToUtc(day, '23:59')
}
export function decisionDeadline(planType: PlanType, item: Item, urgency: Urgency, receivedIso: string, scenario = false): Deadline {
  const rule = resolveRule('decision', planType, item, urgency, localDate(receivedIso), scenario)
  if (!rule) return { due_at: null, rule_id: null, status: 'no_rule', label: NO_RULE, rule: null }
  const due = applyRule(rule, receivedIso)
  return { due_at: due, rule_id: rule.id, status: rule.status === 'proposed' ? 'scenario' : 'in_force', label: rule.unit === 'hours' ? fmtStamp(due) : fmtDate(localDate(due)), rule }
}
export function appealDeadline(planType: PlanType, noticeDate: string): Deadline {
  const rule = resolveRule('appeal', planType, 'service', 'standard', noticeDate)
  if (!rule) return { due_at: null, rule_id: null, status: 'no_rule', label: NO_RULE, rule: null }
  const day = addDays(noticeDate, rule.value)
  return { due_at: localToUtc(day, '23:59'), rule_id: rule.id, status: 'in_force', label: fmtDate(day), rule }
}
