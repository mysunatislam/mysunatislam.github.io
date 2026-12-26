import type { Criterion, Plan, Policy } from '../engine/types'
export const PLANS: Plan[] = [
  { id: 'harbor', name: 'Harbor Medicare Advantage', type: 'medicare_advantage', state: 'NY' },
  { id: 'empire', name: 'Empire Employer', type: 'employer', state: 'NY' },
  { id: 'borough', name: 'Borough Medicaid', type: 'medicaid', state: 'NY' },
  { id: 'metro', name: 'Metro Marketplace', type: 'marketplace', state: 'NY' },
  { id: 'hudson', name: 'Hudson State', type: 'ny_state', state: 'NY' },
]
export const CODES: Record<string, { name: string; plain: string; item: 'service' | 'drug' }> = {
  '72100': { name: 'Lumbar X-ray', plain: 'picture of the lower back bones', item: 'service' },
  '72148': { name: 'Lumbar MRI', plain: 'detailed scan of the lower back', item: 'service' },
  '73721': { name: 'Knee MRI', plain: 'detailed scan of the knee', item: 'service' },
  '27447': { name: 'Knee replacement', plain: 'knee joint surgery', item: 'service' },
  '62323': { name: 'Lower back injection', plain: 'injection near the spine', item: 'service' },
  '29827': { name: 'Shoulder tendon repair', plain: 'keyhole shoulder surgery', item: 'service' },
  J0139: { name: 'Adalimumab', plain: 'injected joint medicine', item: 'drug' },
}
const C = (id: string, short: string, text: string, kind: Criterion['kind'], medicareSource: string | null, owner: Criterion['owner'], extra: Partial<Criterion> = {}): Criterion => ({ id, short, text, kind, medicareSource, owner, ...extra })
const EX = 'Synthetic Medicare-style coverage text'
export const POLICIES: Policy[] = [
  { id: 'POL-LMRI', plans: ['harbor', 'empire', 'borough', 'metro', 'hudson'], code: '72148', name: 'Lumbar MRI', item: 'service', version: '2027.1', source: 'Synthetic policy written for this demo', criteria: [
    C('C1', 'Nerve sign', 'A nerve sign is found on exam', 'finding', EX, 'doctor', { label: 'nerve_sign' }),
    C('C2', 'Therapy', 'At least 42 days of therapy or home exercise in the last 6 months, or a present warning sign', 'care_days', EX, 'therapist', { label: 'nonsurgical_care', threshold: 42, windowDays: 183, waiver: 'warning_sign' }),
    C('C3', 'Recent exam', 'Exam within the last 60 days', 'recent_exam', EX, 'doctor', { threshold: 60 }),
    C('C4', 'No recent MRI', 'No lumbar MRI in the last 12 months', 'no_recent_imaging', EX, 'imaging centre', { windowDays: 365, match: '\\bmri\\b' }),
    C('C5', 'Changes treatment', 'The result will change treatment', 'finding', EX, 'doctor', { label: 'treatment_plan' }),
  ] },
  { id: 'POL-TKA', plans: ['harbor', 'empire', 'borough', 'metro', 'hudson'], code: '27447', name: 'Knee replacement', item: 'service', version: '2027.1', source: 'Synthetic policy written for this demo', criteria: [
    C('C1', 'Joint damage on imaging', 'Imaging shows advanced joint damage', 'finding', EX, 'imaging centre', { label: 'imaging', match: 'bone on bone|grade [34]|severe|kl' }),
    C('C2', 'Non-surgical care', 'At least 90 days of non-surgical care in the last 12 months', 'care_days', EX, 'therapist', { label: 'nonsurgical_care', threshold: 90, windowDays: 365 }),
    C('C3', 'Daily function', 'Pain or loss of function is recorded', 'finding', EX, 'doctor', { label: 'symptom' }),
    C('C4', 'Surgical plan', 'A surgical plan is recorded', 'finding', EX, 'doctor', { label: 'treatment_plan' }),
  ] },
  { id: 'POL-ADA', plans: ['metro', 'empire', 'borough'], code: 'J0139', name: 'Adalimumab', item: 'drug', version: '2027.1', source: 'Synthetic policy written for this demo', criteria: [
    C('C1', 'Active joint disease', 'Active joint symptoms are recorded', 'finding', null, 'doctor', { label: 'symptom' }),
    C('C2', 'First medicine tried', 'Methotrexate or a similar medicine was tried first', 'finding', null, 'doctor', { label: 'medication', match: 'methotrexate|mtx|sulfasalazine|leflunomide' }),
    C('C3', 'Treatment plan', 'A plan with a follow-up date is recorded', 'finding', null, 'doctor', { label: 'treatment_plan' }),
  ] },
  { id: 'POL-ESI', plans: ['harbor', 'empire', 'hudson'], code: '62323', name: 'Lower back injection', item: 'service', version: '2027.1', source: 'Synthetic policy written for this demo', criteria: [
    C('C1', 'Nerve sign', 'A nerve sign is found on exam', 'finding', EX, 'doctor', { label: 'nerve_sign' }),
    C('C2', 'Therapy', 'At least 28 days of therapy or home exercise in the last 6 months', 'care_days', EX, 'therapist', { label: 'nonsurgical_care', threshold: 28, windowDays: 183 }),
    C('C3', 'Imaging', 'Imaging supports the level to be treated', 'finding', EX, 'imaging centre', { label: 'imaging' }),
    C('C4', 'Two medicines tried', 'A medicine was tried and did not give lasting relief', 'finding', null, 'doctor', { label: 'medication' }),
  ] },
  { id: 'POL-KMRI', plans: ['harbor', 'empire', 'borough', 'metro', 'hudson'], code: '73721', name: 'Knee MRI', item: 'service', version: '2027.1', source: 'Synthetic policy written for this demo', criteria: [
    C('C1', 'Symptoms', 'Knee symptoms are recorded', 'finding', EX, 'doctor', { label: 'symptom' }),
    C('C2', 'Therapy', 'At least 28 days of therapy or home exercise in the last 6 months', 'care_days', EX, 'therapist', { label: 'nonsurgical_care', threshold: 28, windowDays: 183 }),
    C('C3', 'X-ray first', 'A knee X-ray was done first', 'finding', EX, 'imaging centre', { label: 'imaging', match: 'x-?ray|\\bxr\\b|radiograph' }),
    C('C4', 'Changes treatment', 'The result will change treatment', 'finding', EX, 'doctor', { label: 'treatment_plan' }),
  ] },
  { id: 'POL-SHO', plans: ['harbor', 'empire', 'hudson', 'borough'], code: '29827', name: 'Shoulder tendon repair', item: 'service', version: '2027.1', source: 'Synthetic policy written for this demo', criteria: [
    C('C1', 'Tear on imaging', 'Imaging shows a full tendon tear', 'finding', EX, 'imaging centre', { label: 'imaging', match: 'tear' }),
    C('C2', 'Therapy', 'At least 42 days of therapy or home exercise in the last 6 months', 'care_days', EX, 'therapist', { label: 'nonsurgical_care', threshold: 42, windowDays: 183 }),
    C('C3', 'Surgical plan', 'A surgical plan is recorded', 'finding', EX, 'doctor', { label: 'treatment_plan' }),
  ] },
]
/** Codes that need no authorization, by plan. Anything unlisted passes to a person. */
export const NO_AUTH: { plan: string; code: string; source: string }[] = PLANS.map((p) => ({ plan: p.id, code: '72100', source: `NA-${p.id.toUpperCase()}-72100` }))
export const planOf = (id: string) => PLANS.find((p) => p.id === id)!
export const policyFor = (plan: string, code: string) => POLICIES.find((p) => p.code === code && p.plans.includes(plan)) ?? null
export type NeedCheck = { need: 'no' | 'yes' | 'unknown'; text: string; source: string | null }
export function needCheck(plan: string, code: string): NeedCheck {
  const no = NO_AUTH.find((n) => n.plan === plan && n.code === code)
  if (no) return { need: 'no', text: 'No authorization needed', source: no.source }
  const p = policyFor(plan, code)
  if (p) return { need: 'yes', text: `Authorization needed: ${p.criteria.length} criteria`, source: p.id }
  return { need: 'unknown', text: "I don't have a rule for this plan", source: null }
}
