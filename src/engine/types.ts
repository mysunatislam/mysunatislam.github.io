export type PlanType = 'medicare_advantage' | 'medicaid' | 'employer' | 'ny_state' | 'marketplace' | 'part_d'
export type Urgency = 'standard' | 'urgent'
export type Item = 'service' | 'drug'
export type Label = 'symptom' | 'nerve_sign' | 'nonsurgical_care' | 'imaging' | 'warning_sign' | 'treatment_plan' | 'medication' | 'other'
export type Polarity = 'present' | 'absent' | 'possible' | 'past'
export type Result = 'met' | 'not_met' | 'not_found'
export type Role = 'coordinator' | 'doctor' | 'patient' | 'steward' | 'admin'
export type AiLevel = 'suggest' | 'auto' | 'off'

export interface Rule {
  id: string
  kind: 'decision' | 'appeal' | 'reason' | 'api' | 'criteria' | 'ai'
  planTypes: PlanType[]
  item: Item | 'any'
  urgency: Urgency | 'any'
  value: number
  unit: 'calendar_days' | 'business_days' | 'hours' | 'none'
  from: string
  to: string | null
  status: 'in_force' | 'proposed'
  cite: string
  url: string
  text: string
}
export interface Plan { id: string; name: string; type: PlanType; state: string }
export type CriterionKind = 'finding' | 'care_days' | 'recent_exam' | 'no_recent_imaging'
export interface Criterion {
  id: string
  text: string
  short: string
  kind: CriterionKind
  label?: Label
  threshold?: number
  windowDays?: number
  waiver?: Label
  match?: string
  medicareSource: string | null
  owner: 'doctor' | 'therapist' | 'patient' | 'imaging centre'
}
export interface Policy { id: string; plans: string[]; code: string; name: string; item: Item; version: string; source: string; criteria: Criterion[] }
export interface ChartLine { line_no: number; text: string; part2?: boolean; added?: boolean }
export interface LabelledLine extends ChartLine {
  label: Label
  polarity: Polarity
  dates: string[]
  confidence: number
  evidence_words: string[]
  needs_review: boolean
  ignored_instruction: boolean
  /** Warning phrases found present, by segment. */
  warning_present: boolean
  by_hand?: boolean
  /** The model gave another label, but the text holds warning words. A person must look. */
  warning_words?: boolean
}
export interface Finding { criterion_id: string; result: Result; line_no: number | null; lines: number[]; amount: number | null; needed: number | null; note: string }
export interface Gap { criterion_id: string; headline: string; who: string; question: string }
export interface CaseRecord {
  id: string
  alias: string
  age: number
  plan: string
  code: string
  doctor: string
  urgency: Urgency
  received_at: string
  stage: 'draft' | 'sent' | 'denied' | 'approved' | 'info_requested' | 'recheck'
  chart: ChartLine[]
  lang: 'en' | 'es' | 'bn'
  attested?: { by: string; at: string }
  denial?: { notice_date: string; reason: string }
  info?: { item: string; answer_by: string; line_no: number | null }
  approval?: { ends: string; visit: string }
  part2_consent?: boolean
  note?: string
}
export interface Sentence { text: string; kind: 'clinical' | 'admin'; line_no: number | null; case_id: string; user_added?: boolean }
export interface AuditRow { seq: number; at: string; actor: string; action: string; before: string; after: string; prev_hash: string; hash: string }
export interface Step { agent: string; input_id: string; output: unknown; confidence: number | null; rule_ids: string[]; ms: number; approved_by: string | null; note?: string }
