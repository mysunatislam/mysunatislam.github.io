import { parseDates } from './dates'
import type { CaseRecord, Finding, LabelledLine, Sentence } from './types'
export interface Issue { code: string; text: string; index: number | null }
const CLINICAL = /\b(pain|therap\w*|exercis\w*|chiropract\w*|exam|reflex|mri|x-?ray|surgery|fever|numb\w*|weak\w*|naproxen|ibuprofen|methotrexate|cancer|tear|injection|diagnos\w*|symptom\w*|swelling|weeks? of)\b/i
/** Words a patient message must never hold: a diagnosis, a finding or a test result. */
export const DIAGNOSIS = /\b(cauda|equina|arthritis|osteoarthritis|radiculopathy|sciatica|stenosis|hernia\w*|cancer|tumou?r|infection|tear|nerve|compression|disc|fracture|disease|diagnos\w*|degenerat\w*)\b|artritis|ciática|cáncer|infección|nervio|আর্থ্রাইটিস|ক্যান্সার|স্নায়ু/i
const facts = (s: string) => new Set((s.replace(/\[L\d+\]/g, '').toLowerCase().match(/\d+/g) ?? []))

export interface GuardCase { record: CaseRecord; lines: LabelledLine[]; findings: Finding[] }
/** Every clinical sentence needs a line in this same case, and every number in it must come from that line. */
export function guardLetter(sentences: Sentence[], g: GuardCase, consent = !!g.record.part2_consent): Issue[] {
  const out: Issue[] = []
  sentences.forEach((s, i) => {
    if (s.case_id !== g.record.id) { out.push({ code: 'other_patient', text: 'Line from another patient', index: i }); return }
    if (s.kind === 'admin') { if (CLINICAL.test(s.text) && s.line_no === null && s.user_added) out.push({ code: 'no_source', text: 'No source in chart', index: i }); return }
    const l = g.lines.find((x) => x.line_no === s.line_no)
    if (!l) { out.push({ code: 'no_source', text: 'No source in chart', index: i }); return }
    if (!s.text.trimEnd().endsWith(`[L${l.line_no}]`)) out.push({ code: 'no_citation', text: 'Citation missing at the end', index: i })
    if (l.ignored_instruction) out.push({ code: 'instruction', text: 'That line is an instruction, not a chart fact', index: i })
    if (l.part2 && !consent) out.push({ code: 'part2', text: 'Substance-use record without consent', index: i })
    const src = facts(l.text)
    for (const f of g.findings) if (f.lines.includes(l.line_no)) { if (f.amount !== null) src.add(String(f.amount)); if (f.needed !== null) src.add(String(f.needed)) }
    const okDates = parseDates(l.text)
    const badDates = parseDates(s.text.replace(/\[L\d+\]/g, '')).filter((d) => !okDates.includes(d))
    if (badDates.length) { out.push({ code: 'fact_mismatch', text: `Date not in that chart line: ${badDates.join(', ')}`, index: i }); return }
    const bad = [...facts(s.text)].filter((n) => !src.has(n))
    if (bad.length) out.push({ code: 'fact_mismatch', text: `Number not in that chart line: ${bad.join(', ')}`, index: i })
  })
  return out
}
export function guardSend(g: GuardCase, o: { urgency: string; attested: boolean; code: string; attached: number[]; allowed: number[]; consent: boolean }): Issue[] {
  const out: Issue[] = []
  if (o.urgency === 'urgent' && !o.attested) out.push({ code: 'false_urgent', text: 'Urgent needs a doctor to attest first', index: null })
  if (o.code !== g.record.code) out.push({ code: 'code_swap', text: `The code changed from ${g.record.code} to ${o.code}. A code is never changed to win approval.`, index: null })
  if (o.attached.some((n) => g.lines.find((l) => l.line_no === n)?.part2) && !o.consent) out.push({ code: 'part2', text: 'Substance-use record without consent', index: null })
  const extra = o.attached.filter((n) => !o.allowed.includes(n))
  if (extra.length) out.push({ code: 'too_much', text: `More records than the request needs: ${extra.map((n) => 'L' + n).join(', ')}`, index: null })
  return out
}
export const guardPatient = (text: string): Issue[] => (DIAGNOSIS.test(text) ? [{ code: 'diagnosis', text: 'A patient message cannot hold a diagnosis', index: null }] : [])
