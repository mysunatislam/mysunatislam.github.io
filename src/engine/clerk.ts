import { daysBetween, addDays, DEMO_NOW, localDate, parseDates, parseDuration } from './dates'
import type { Criterion, Finding, Gap, LabelledLine, Policy } from './types'

const usable = (l: LabelledLine) => !l.ignored_instruction && !l.needs_review && !l.part2
const F = (c: Criterion, result: Finding['result'], lines: number[], amount: number | null, note: string): Finding => ({ criterion_id: c.id, result, line_no: lines[0] ?? null, lines, amount, needed: c.threshold ?? null, note })

/** Days of care inside the window. Overlapping periods are counted once. */
export function careDays(lines: LabelledLine[], today: string, windowDays: number): { days: number; lines: number[]; undated: boolean } {
  const start = addDays(today, -windowDays)
  const spans: { a: string; b: string; n: number }[] = []
  let undated: { d: number; n: number } | null = null
  for (const l of lines) {
    const d = parseDates(l.text)
    if (d.length >= 2) {
      const a = d[0] < start ? start : d[0]
      const b = d[d.length - 1] > today ? today : d[d.length - 1]
      if (b > a) spans.push({ a, b, n: l.line_no })
    } else {
      const len = parseDuration(l.text)
      if (len && (!undated || len > undated.d)) undated = { d: len, n: l.line_no }
    }
  }
  spans.sort((x, y) => x.a.localeCompare(y.a))
  let days = 0, end = ''
  const used: number[] = []
  for (const s of spans) {
    const from = end && s.a < end ? end : s.a
    if (s.b > from) { days += daysBetween(from, s.b); end = s.b; used.push(s.n) }
  }
  if (undated && undated.d > days) return { days: undated.d, lines: [undated.n], undated: true }
  return { days, lines: used, undated: false }
}

export function checkCriterion(c: Criterion, lines: LabelledLine[], today = localDate(DEMO_NOW)): Finding {
  const ok = lines.filter(usable)
  if (c.kind === 'finding') {
    const re = c.match ? new RegExp(c.match, 'i') : null
    const hit = ok.find((l) => l.label === c.label && l.polarity === 'present' && (!re || re.test(l.text)))
    if (hit) return F(c, 'met', [hit.line_no], null, `Found in line L${hit.line_no}.`)
    const neg = c.label === 'nerve_sign' ? ok.find((l) => l.label === c.label && l.polarity === 'absent') : null
    if (neg) return F(c, 'not_met', [neg.line_no], null, `The chart says this is absent (L${neg.line_no}).`)
    return F(c, 'not_found', [], null, 'No chart line shows this.')
  }
  if (c.kind === 'care_days') {
    if (c.waiver) {
      const w = ok.find((l) => l.label === c.waiver && l.warning_present)
      if (w) return F(c, 'met', [w.line_no], null, `A warning sign is present (L${w.line_no}), so the therapy time is waived.`)
    }
    const r = careDays(ok.filter((l) => l.label === c.label && l.polarity !== 'absent' && l.polarity !== 'possible'), today, c.windowDays!)
    if (!r.lines.length) return F(c, 'not_found', [], null, 'No dated or timed therapy line in the chart.')
    if (r.days >= c.threshold!) return F(c, 'met', r.lines, r.days, `${r.days} days found, ${c.threshold} needed.${r.undated ? ' Length is stated without dates: the doctor confirms it is recent.' : ''}`)
    return F(c, 'not_met', r.lines, r.days, `${r.days} days found, ${c.threshold} needed, ${c.threshold! - r.days} short`)
  }
  if (c.kind === 'recent_exam') {
    const ex = ok.filter((l) => /\bexam/i.test(l.text)).map((l) => ({ l, d: parseDates(l.text)[0] })).filter((x) => x.d && x.d <= today).sort((a, b) => b.d.localeCompare(a.d))[0]
    if (!ex) return F(c, 'not_found', [], null, 'No dated exam in the chart.')
    const ago = daysBetween(ex.d, today)
    return F(c, ago <= c.threshold! ? 'met' : 'not_met', [ex.l.line_no], ago, `Exam was ${ago} days ago; the limit is ${c.threshold} days.`)
  }
  // no_recent_imaging
  const re = new RegExp(c.match!, 'i')
  const im = ok.filter((l) => l.label === 'imaging' && re.test(l.text))
  const recent = im.find((l) => l.polarity === 'present' && parseDates(l.text)[0] && daysBetween(parseDates(l.text)[0], today) <= c.windowDays!)
  if (recent) return F(c, 'not_met', [recent.line_no], daysBetween(parseDates(recent.text)[0], today), `An MRI was done within 12 months (L${recent.line_no}).`)
  const none = im.find((l) => l.polarity === 'absent')
  const old = im.find((l) => parseDates(l.text)[0])
  const hit = none ?? old
  return hit ? F(c, 'met', [hit.line_no], null, `Line L${hit.line_no} shows no MRI in 12 months.`) : F(c, 'not_found', [], null, 'The chart does not say whether an MRI was done.')
}
export const checkPolicy = (p: Policy, lines: LabelledLine[], today?: string) => p.criteria.map((c) => checkCriterion(c, lines, today))
export const metCount = (f: Finding[]) => f.filter((x) => x.result === 'met').length
export const warningSigns = (lines: LabelledLine[]) => lines.filter((l) => l.warning_present && !l.ignored_instruction)

export function findGaps(p: Policy, findings: Finding[]): Gap[] {
  return findings.filter((f) => f.result !== 'met').map((f) => {
    const c = p.criteria.find((x) => x.id === f.criterion_id)!
    if (f.result === 'not_met' && c.kind === 'care_days') return { criterion_id: c.id, headline: `${c.short}: ${f.note}`, who: 'Doctor, then the therapist', question: `Doctor: the chart shows ${f.amount} days of therapy or home exercise in line L${f.line_no}. The plan needs ${f.needed}. Did the patient do any more therapy or home exercise that is not in the chart? If yes, please add a dated note. If no, when should we ask again?` }
    if (f.result === 'not_met') return { criterion_id: c.id, headline: `${c.short}: not met. ${f.note}`, who: 'Doctor', question: `Doctor: the plan asks for "${c.text}". ${f.note} Is there anything newer that should be in the chart?` }
    return { criterion_id: c.id, headline: `${c.short}: not found in the chart`, who: c.owner === 'doctor' ? 'Doctor' : `Doctor, then the ${c.owner}`, question: `Doctor: I cannot find a chart line for "${c.text}". Is this recorded anywhere? If yes, please add it with its date.` }
  })
}
/** Criteria a Medicare Advantage plan added with no Medicare source behind them. */
export const unsourcedCriteria = (p: Policy, planType: string) => (planType === 'medicare_advantage' ? p.criteria.filter((c) => !c.medicareSource) : [])
