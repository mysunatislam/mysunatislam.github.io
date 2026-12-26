import { CODES, planOf } from '../data/policies'
import type { CaseRecord, Finding, LabelledLine, Policy, Sentence } from './types'
import { decisionDeadline } from './deadline'
import { localDate } from './dates'
import { CLOSING } from './ondevice'
export interface WriterMemory { style: 'plain' | 'formal'; signer: string; extra: string[] }
const clean = (t: string) => t.replace(/\.$/, '')
const quote = (l: LabelledLine) => `"${clean(l.text)}." [L${l.line_no}]`

/** Lines a request may include: those behind a met criterion, plus what this plan has asked for before. */
export function neededLines(findings: Finding[], lines: LabelledLine[], extra: string[] = []): number[] {
  const set = new Set(findings.filter((f) => f.result === 'met').flatMap((f) => f.lines))
  for (const e of extra) { const l = lines.find((x) => !x.part2 && !x.ignored_instruction && new RegExp(e, 'i').test(x.text)); if (l) set.add(l.line_no) }
  return [...set].sort((a, b) => a - b)
}
export function writeLetter(rec: CaseRecord, policy: Policy, lines: LabelledLine[], findings: Finding[], mem: WriterMemory): Sentence[] {
  const S = (text: string, line_no: number | null = null): Sentence => ({ text, line_no, kind: line_no ? 'clinical' : 'admin', case_id: rec.id })
  const out: Sentence[] = [
    S(`To: ${planOf(rec.plan).name}, prior authorization team.`),
    S(mem.style === 'formal' ? `We respectfully request prior authorization for code ${rec.code} (${CODES[rec.code].name}) for ${rec.alias}, case ${rec.id}.` : `Please approve code ${rec.code} (${CODES[rec.code].name}) for ${rec.alias}, case ${rec.id}.`),
    S(`Policy ${policy.id}, version ${policy.version}. Each point below quotes the chart.`),
  ]
  const used = new Set<number>()
  for (const f of findings.filter((x) => x.result === 'met')) {
    const c = policy.criteria.find((x) => x.id === f.criterion_id)!
    for (const n of f.lines) {
      const l = lines.find((x) => x.line_no === n)!
      used.add(n)
      const lead = c.kind === 'care_days' && f.amount !== null && f.lines.length === 1 ? `${c.short} lasted ${f.amount} days, and the policy asks for ${f.needed}` : c.short
      out.push(S(`${lead}: ${quote(l)}`, n))
    }
  }
  for (const n of neededLines(findings, lines, mem.extra)) if (!used.has(n)) out.push(S(`This plan often asks for this item: ${quote(lines.find((x) => x.line_no === n)!)}`, n))
  out.push(S(CLOSING), S(`For review and signature by ${mem.signer || rec.doctor}.`))
  return out
}
export function writeAppeal(rec: CaseRecord, policy: Policy, lines: LabelledLine[], findings: Finding[], appealBy: string, ruleId: string, signer: string): { sentences: Sentence[]; key: number | null } {
  const S = (text: string, line_no: number | null = null): Sentence => ({ text, line_no, kind: line_no ? 'clinical' : 'admin', case_id: rec.id })
  const reason = rec.denial!.reason
  const want = /non-surgical|therapy|conservative/i.test(reason) ? 'nonsurgical_care' : /x-?ray|imaging/i.test(reason) ? 'imaging' : /nerve|exam/i.test(reason) ? 'nerve_sign' : null
  const key = lines.find((l) => l.label === want && l.polarity === 'present')?.line_no ?? null
  const out = [S(`To: ${planOf(rec.plan).name}, appeals team. This is an appeal for case ${rec.id}, code ${rec.code}.`), S(`Your notice gave this reason: "${reason}".`)]
  if (key) {
    const f = findings.find((x) => x.lines.includes(key) && x.amount !== null)
    out.push(S(`The chart answers that reason${f ? ` with ${f.amount} days of care` : ''}: ${quote(lines.find((l) => l.line_no === key)!)}`, key))
  }
  for (const f of findings.filter((x) => x.result === 'met')) for (const n of f.lines) if (n !== key) out.push(S(`${policy.criteria.find((c) => c.id === f.criterion_id)!.short}: ${quote(lines.find((l) => l.line_no === n)!)}`, n))
  out.push(S(`Please overturn the decision. This appeal is due by ${appealBy} (${ruleId}).`), S(`For review and signature by ${signer || rec.doctor}.`))
  return { sentences: out, key }
}

export type PatientStatus = 'preparing' | 'waiting' | 'more_info' | 'approved' | 'appeal' | 'recheck'
type Lang = 'en' | 'es' | 'bn'
export const PT: Record<Lang, { title: string; status: string; next: string; answer: string; none: string; help: string; danger: string; s: Record<PatientStatus, [string, string]> }> = {
  en: { title: 'Your care request', status: 'Status', next: 'Next step', answer: 'Answer expected by', none: 'The clinic will tell you the date', help: 'Questions? Call the clinic front desk.', danger: 'If you suddenly feel much worse, call 911. Do not wait for this approval.', s: {
    preparing: ['We are getting your request ready.', 'Your doctor will check it and sign it. You do not need to do anything.'], waiting: ['We sent your request. The health plan is reviewing it.', 'Wait for the answer. We will call you when it comes.'], more_info: ['The health plan asked us for one more item.', 'We are sending it. You do not need to do anything.'], approved: ['Your request was approved.', 'Call the clinic to book your visit.'], appeal: ['The health plan said no the first time. We are asking again.', 'Your doctor will sign the new request. We will call you.'], recheck: ['Your approval needs a new check before your visit.', 'We are checking it. Please keep your visit date.'] } },
  es: { title: 'Su solicitud de atención', status: 'Estado', next: 'Próximo paso', answer: 'Respuesta esperada a más tardar el', none: 'La clínica le dirá la fecha', help: '¿Preguntas? Llame a la recepción de la clínica.', danger: 'Si de repente se siente mucho peor, llame al 911. No espere esta aprobación.', s: {
    preparing: ['Estamos preparando su solicitud.', 'Su médico la revisará y la firmará. Usted no tiene que hacer nada.'], waiting: ['Enviamos su solicitud. El plan de salud la está revisando.', 'Espere la respuesta. Le llamaremos cuando llegue.'], more_info: ['El plan de salud nos pidió un dato más.', 'Lo estamos enviando. Usted no tiene que hacer nada.'], approved: ['Su solicitud fue aprobada.', 'Llame a la clínica para programar su visita.'], appeal: ['El plan de salud dijo que no la primera vez. Lo estamos pidiendo de nuevo.', 'Su médico firmará la nueva solicitud. Le llamaremos.'], recheck: ['Hay que revisar de nuevo su aprobación antes de su visita.', 'La estamos revisando. Mantenga la fecha de su visita.'] } },
  bn: { title: 'আপনার চিকিৎসার আবেদন', status: 'অবস্থা', next: 'পরের ধাপ', answer: 'যে তারিখের মধ্যে উত্তর আসার কথা', none: 'ক্লিনিক আপনাকে তারিখ জানাবে', help: 'প্রশ্ন আছে? ক্লিনিকের ফ্রন্ট ডেস্কে ফোন করুন।', danger: 'হঠাৎ খুব বেশি খারাপ লাগলে 911 নম্বরে ফোন করুন। এই অনুমোদনের জন্য অপেক্ষা করবেন না।', s: {
    preparing: ['আমরা আপনার আবেদন তৈরি করছি।', 'আপনার ডাক্তার এটি দেখে সই করবেন। আপনাকে কিছু করতে হবে না।'], waiting: ['আমরা আপনার আবেদন পাঠিয়েছি। হেলথ প্ল্যান এটি দেখছে।', 'উত্তরের জন্য অপেক্ষা করুন। উত্তর এলে আমরা ফোন করব।'], more_info: ['হেলথ প্ল্যান আরও একটি তথ্য চেয়েছে।', 'আমরা তা পাঠাচ্ছি। আপনাকে কিছু করতে হবে না।'], approved: ['আপনার আবেদন অনুমোদিত হয়েছে।', 'ভিজিট ঠিক করতে ক্লিনিকে ফোন করুন।'], appeal: ['হেলথ প্ল্যান প্রথমবার না বলেছে। আমরা আবার আবেদন করছি।', 'আপনার ডাক্তার নতুন আবেদনে সই করবেন। আমরা ফোন করব।'], recheck: ['ভিজিটের আগে আপনার অনুমোদন আবার যাচাই করতে হবে।', 'আমরা যাচাই করছি। ভিজিটের তারিখ ঠিক রাখুন।'] } },
}
export function patientMessage(rec: CaseRecord, stage: CaseRecord['stage'], lang: Lang, scenario = false) {
  const st: PatientStatus = stage === 'draft' ? 'preparing' : stage === 'sent' ? 'waiting' : stage === 'info_requested' ? 'more_info' : stage === 'approved' ? 'approved' : stage === 'denied' ? 'appeal' : 'recheck'
  const d = st === 'approved' || st === 'appeal' || st === 'recheck' ? null : decisionDeadline(planOf(rec.plan).type, CODES[rec.code].item, rec.urgency, rec.received_at, scenario)
  const date = d?.due_at ? new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : lang === 'es' ? 'es-US' : 'bn-BD', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(Date.parse(localDate(d.due_at) + 'T12:00:00Z')) : null
  const t = PT[lang]
  return { ...t, statusText: t.s[st][0], nextText: t.s[st][1], date, all: [t.title, ...t.s[st], date ?? t.none].join(' ') }
}
