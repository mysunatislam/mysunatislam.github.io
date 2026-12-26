import type { PlanType, Rule } from '../engine/types'
const ALL: PlanType[] = ['medicare_advantage', 'medicaid', 'employer', 'ny_state', 'marketplace', 'part_d']
const ecfr = (title: number, sec: string) => `https://www.ecfr.gov/current/title-${title}/section-${sec}`
const R = (id: string, kind: Rule['kind'], planTypes: PlanType[], item: Rule['item'], urgency: Rule['urgency'], value: number, unit: Rule['unit'], from: string, to: string | null, cite: string, url: string, text: string, status: Rule['status'] = 'in_force'): Rule => ({ id, kind, planTypes, item, urgency, value, unit, from, to, status, cite, url, text })

export const RULES: Rule[] = [
  R('R-MA-STD', 'decision', ['medicare_advantage'], 'service', 'standard', 7, 'calendar_days', '2026-01-01', null, '42 CFR 422.568', ecfr(42, '422.568'), 'Medicare Advantage service, standard: 7 calendar days.'),
  R('R-MA-STD', 'decision', ['medicare_advantage'], 'service', 'standard', 14, 'calendar_days', '2000-01-01', '2025-12-31', '42 CFR 422.568', ecfr(42, '422.568'), 'Medicare Advantage service, standard, before 2026: 14 calendar days.'),
  R('R-MA-URG', 'decision', ['medicare_advantage'], 'service', 'urgent', 72, 'hours', '2000-01-01', null, '42 CFR 422.572', ecfr(42, '422.572'), 'Medicare Advantage service, urgent: 72 hours.'),
  R('R-MCD', 'decision', ['medicaid'], 'service', 'standard', 7, 'calendar_days', '2026-01-01', null, '42 CFR 438.210', ecfr(42, '438.210'), 'Medicaid managed care, standard: 7 calendar days for rating periods from 1 Jan 2026.'),
  R('R-MCD', 'decision', ['medicaid'], 'service', 'urgent', 72, 'hours', '2026-01-01', null, '42 CFR 438.210', ecfr(42, '438.210'), 'Medicaid managed care, urgent: 72 hours.'),
  R('R-EMP', 'decision', ['employer'], 'any', 'standard', 15, 'calendar_days', '2000-01-01', null, '29 CFR 2560.503-1', ecfr(29, '2560.503-1'), 'Employer plan, standard: 15 days.'),
  R('R-EMP', 'decision', ['employer'], 'any', 'urgent', 72, 'hours', '2000-01-01', null, '29 CFR 2560.503-1', ecfr(29, '2560.503-1'), 'Employer plan, urgent: 72 hours.'),
  R('R-NY', 'decision', ['ny_state'], 'any', 'standard', 3, 'business_days', '2000-01-01', null, 'N.Y. Insurance Law 4903', 'https://www.nysenate.gov/legislation/laws/ISC/4903', 'New York state-regulated plan: 3 business days after the needed information arrives.'),
  R('R-MKT-URG', 'decision', ['marketplace'], 'any', 'urgent', 72, 'hours', '2000-01-01', null, '45 CFR 147.136', ecfr(45, '147.136'), 'Marketplace plan, urgent: 72 hours.'),
  R('R-PTD', 'decision', ['part_d'], 'drug', 'standard', 72, 'hours', '2000-01-01', null, '42 CFR 423.568', ecfr(42, '423.568'), 'Medicare Part D drug, standard: 72 hours.'),
  R('R-PTD', 'decision', ['part_d'], 'drug', 'urgent', 24, 'hours', '2000-01-01', null, '42 CFR 423.572', ecfr(42, '423.572'), 'Medicare Part D drug, urgent: 24 hours.'),
  R('R-DRUG-PROP', 'decision', ['marketplace', 'medicaid', 'medicare_advantage'], 'drug', 'urgent', 24, 'hours', '2026-04-14', null, 'CMS-0062-P (FR 2026-07205, 14 Apr 2026)', 'https://www.federalregister.gov/d/2026-07205', 'Proposed: urgent drug decisions in 24 hours at more plans. Never used unless a steward runs it as a scenario.', 'proposed'),
  R('R-REASON', 'reason', ['medicare_advantage', 'medicaid', 'marketplace'], 'service', 'any', 0, 'none', '2026-01-01', null, 'CMS-0057-F', 'https://www.cms.gov/cms-interoperability-and-prior-authorization-final-rule-cms-0057-f', 'A denial must state a specific reason. Drugs excluded.'),
  R('R-API', 'api', ['medicare_advantage', 'medicaid', 'marketplace'], 'service', 'any', 0, 'none', '2027-01-01', null, 'CMS-0057-F', 'https://www.cms.gov/cms-interoperability-and-prior-authorization-final-rule-cms-0057-f', 'A FHIR Prior Authorization API is due 1 Jan 2027. Drugs excluded.'),
  R('R-MA-APPEAL', 'appeal', ['medicare_advantage'], 'any', 'any', 65, 'calendar_days', '2000-01-01', null, '42 CFR 422.582', ecfr(42, '422.582'), 'Medicare Advantage appeal: 65 calendar days from the notice date.'),
  R('R-EMP-APPEAL', 'appeal', ['employer'], 'any', 'any', 180, 'calendar_days', '2000-01-01', null, '29 CFR 2560.503-1', ecfr(29, '2560.503-1'), 'Employer plan appeal: 180 days from the notice.'),
  R('R-MA-CRIT', 'criteria', ['medicare_advantage'], 'any', 'any', 0, 'none', '2024-01-01', null, '42 CFR 422.101(b)', ecfr(42, '422.101'), "A Medicare Advantage plan must follow Medicare's coverage rules and may add its own criteria only where those are not fully set."),
  R('R-AI-CA', 'ai', ALL, 'any', 'any', 0, 'none', '2025-01-01', null, 'California SB 1120', 'https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB1120', 'In California a licensed clinician, not AI alone, decides medical necessity.'),
]
export const RULE_KEY = (r: Rule) => `${r.id}|${r.urgency}|${r.from}`
