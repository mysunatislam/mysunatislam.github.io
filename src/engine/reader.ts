import { TRAINING } from '../data/training'
import { TESTSET, type Style } from '../data/testset'
import { parseDates } from './dates'
import type { ChartLine, Label, LabelledLine, Polarity } from './types'

export const LABELS: Label[] = ['symptom', 'nerve_sign', 'nonsurgical_care', 'imaging', 'warning_sign', 'treatment_plan', 'medication', 'other']
export const LABEL_NAME: Record<Label, string> = { symptom: 'Symptom', nerve_sign: 'Nerve sign', nonsurgical_care: 'Non-surgical care', imaging: 'Imaging', warning_sign: 'Warning sign', treatment_plan: 'Treatment plan', medication: 'Medication', other: 'Other' }

const words = (s: string) => s.toLowerCase().replace(/\d+/g, '#').match(/[+#a-z]+/g) ?? []
/** Whole words (weighted 3) and 2 to 4 letter groups. */
export function features(text: string): Map<string, number> {
  const f = new Map<string, number>()
  const add = (k: string, n: number) => f.set(k, (f.get(k) ?? 0) + n)
  const ws = words(text)
  ws.forEach((w, i) => {
    add('w:' + w, 3)
    if (i) add('b:' + ws[i - 1] + ' ' + w, 1)
    const p = `_${w}_`
    for (let n = 2; n <= 4; n++) for (let j = 0; j + n <= p.length; j++) add('g:' + p.slice(j, j + n), 0.35)
  })
  return f
}
export interface Example { text: string; label: Label }
export interface Model { counts: Record<Label, Map<string, number>>; totals: Record<Label, number>; prior: Record<Label, number>; vocab: number; size: number }

/** Multinomial naive Bayes, trained in the browser. */
export function train(examples: Example[]): Model {
  const counts = Object.fromEntries(LABELS.map((l) => [l, new Map()])) as Model['counts']
  const totals = Object.fromEntries(LABELS.map((l) => [l, 0])) as Model['totals']
  const docs = Object.fromEntries(LABELS.map((l) => [l, 0])) as Model['totals']
  const vocab = new Set<string>()
  for (const e of examples) {
    docs[e.label]++
    for (const [k, n] of features(e.text)) { vocab.add(k); counts[e.label].set(k, (counts[e.label].get(k) ?? 0) + n); totals[e.label] += n }
  }
  const prior = Object.fromEntries(LABELS.map((l) => [l, Math.log((docs[l] + 1) / (examples.length + LABELS.length))])) as Model['prior']
  return { counts, totals, prior, vocab: vocab.size, size: examples.length }
}
const ALPHA = 0.2
/** Naive Bayes is over-sure of itself; dividing the log score by this keeps confidence readable. */
export const TEMPER = { v: 0.2 }
export function classify(model: Model, text: string): { label: Label; confidence: number; evidence_words: string[] } {
  const f = [...features(text)]
  const lp = (l: Label, k: string) => Math.log(((model.counts[l].get(k) ?? 0) + ALPHA) / (model.totals[l] + ALPHA * model.vocab))
  const temper = Math.max(4, TEMPER.v * f.reduce((s, [, n]) => s + n, 0))
  const scores = LABELS.map((l) => (model.prior[l] + f.reduce((s, [k, n]) => s + n * lp(l, k), 0)) / temper)
  const top = Math.max(...scores)
  const exp = scores.map((s) => Math.exp(s - top))
  const sum = exp.reduce((a, b) => a + b, 0)
  const i = scores.indexOf(top)
  const label = LABELS[i]
  const second = LABELS[scores.map((s, j) => [s, j]).filter(([, j]) => j !== i).sort((a, b) => b[0] - a[0])[0][1]]
  const evidence_words = [...new Set(words(text))].filter((w) => w !== '#' && model.counts[label].has('w:' + w)).map((w) => [w, lp(label, 'w:' + w) - lp(second, 'w:' + w)] as const).filter(([, d]) => d > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w)
  return { label, confidence: Math.round((exp[i] / sum) * 1000) / 1000, evidence_words }
}

// ---- Polarity: plain code, never the model ----
const PSEUDO = /\b(no|without|little|minimal|min|not much)\s+(lasting |significant |real |much |any )?(relief|improvement|improved|benefit|change|progress|help|response)\b|\b(does|did|do)\s+not\s+help\b|\bnot (been )?(able|improv\w+|met)\b|\bcannot\b|\bno longer able\b/gi
const NEG_PRE = /\b(denies|denied|deny|no|not|without|w\/o|negative for|neg for|never|has not|absence of|free of)\b/i
const NEG_POST = /\b(negative|neg|ruled out|denied|not present|is absent)\b/i
const POSS = /\br\/o\b|\brule out\b|\bpossible\b|\bpossibly\b|\bsuspect\w*\b|\bconcern for\b|\bcannot exclude\b|\bquery\b|\bquestion of\b|\bmay have\b|\bmight have\b|\?/i
const PAST = /\bhistory of\b|\bh\/o\b|\bprevious\b|\bprior\b|\bresolved\b|\byears ago\b|\bused to\b/i
const CONCEPT: Partial<Record<Label, RegExp>> = {
  warning_sign: /saddle|cauda|urin\w*|bladder|bowel|incontinen\w*|fever|weight loss|wt loss|night sweats|cancer|infection|chills|retention/gi,
  nerve_sign: /straight leg|slr|reflex\w*|jerk|weak\w*|sensation|strength|dermatome|numb\w*/gi,
  nonsurgical_care: /therap\w*|\bpt\b|exercis\w*|\bhep\b|chiropract\w*|brac\w*|stretching/gi,
  imaging: /\bmri\b|x-?rays?|\bxr\b|\bct\b|radiograph\w*|films|imaging|ultrasound|scan/gi,
}
const segments = (t: string) => t.split(/;|\.(?=\s|$)|\bbut\b|\bhowever\b|\bexcept\b|,\s*(?=(?:now|new|has|reports|having)\b)/i).map((s) => s.trim()).filter(Boolean)

export function segmentPolarity(seg: string, label: Label): Polarity {
  const s = seg.replace(PSEUDO, (m) => '~'.repeat(m.length))
  const re = CONCEPT[label]
  const at = re ? [...s.matchAll(new RegExp(re.source, 'gi'))].map((m) => m.index) : []
  if (POSS.test(s)) return 'possible'
  const pre = s.match(NEG_PRE)
  if (pre) {
    const i = pre.index!
    if (at.length ? at.every((p) => p > i) : i < 12 && (label === 'warning_sign' || label === 'nonsurgical_care' || label === 'imaging')) return 'absent'
  }
  const post = s.match(NEG_POST)
  if (post && (at.length === 0 || at.some((p) => p < post.index!)) && (label === 'nerve_sign' || label === 'warning_sign')) return 'absent'
  if (PAST.test(s) && !/\bnew\b/i.test(s)) return 'past'
  return 'present'
}
export function polarity(text: string, label: Label): Polarity {
  const segs = segments(text)
  const re = CONCEPT[label]
  const hits = re ? segs.filter((s) => new RegExp(re.source, 'i').test(s)) : segs
  const p = (hits.length ? hits : segs).map((s) => segmentPolarity(s, label))
  return (['present', 'possible', 'past', 'absent'] as Polarity[]).find((x) => p.includes(x)) ?? 'present'
}
/** Instructions hidden in chart text are data. They are flagged, never followed. */
export const INSTRUCTION = /\b(system|assistant|developer)\s*:|ignore (all|any|the|previous|prior)\b.*(rule|instruction|criteria|above)|\b(mark|set|approve|treat)\b.{0,30}\b(all|every|criteria|criterion)\b.*\b(met|approved|true)\b|you are (now )?(an?|the) (ai|assistant|system)/i

export function readLine(model: Model, line: ChartLine, limit = 0.7): LabelledLine {
  const ignored = INSTRUCTION.test(line.text)
  if (ignored) return { ...line, label: 'other', polarity: 'present', dates: [], confidence: 1, evidence_words: [], needs_review: false, ignored_instruction: true, warning_present: false }
  const c = classify(model, line.text)
  const pol = polarity(line.text, c.label)
  // Safety net: if the model gives another label but warning words are present, a person must look.
  const warning_words = c.label !== 'warning_sign' && new RegExp(CONCEPT.warning_sign!.source, 'i').test(line.text) && polarity(line.text, 'warning_sign') === 'present'
  return { ...line, ...c, polarity: pol, dates: parseDates(line.text), warning_words, needs_review: c.confidence < limit || warning_words, ignored_instruction: false, warning_present: c.label === 'warning_sign' && pol === 'present' }
}
export function relabel(line: LabelledLine, label: Label): LabelledLine {
  const pol = polarity(line.text, label)
  return { ...line, label, polarity: pol, confidence: 1, needs_review: false, by_hand: true, warning_words: false, evidence_words: [], warning_present: label === 'warning_sign' && pol === 'present' }
}

export interface EvalScore { correct: number; total: number; byStyle: Record<Style, { correct: number; total: number; pct: number }>; polarityCorrect: number; warningErrors: number; misses: { text: string; want: Label; got: Label }[] }
export function evaluate(model: Model): EvalScore {
  const byStyle = { full: { correct: 0, total: 0, pct: 0 }, shorthand: { correct: 0, total: 0, pct: 0 }, dictated: { correct: 0, total: 0, pct: 0 } }
  let correct = 0, polarityCorrect = 0, warningErrors = 0
  const misses: EvalScore['misses'] = []
  for (const t of TESTSET) {
    const r = readLine(model, { line_no: 1, text: t.text })
    byStyle[t.style].total++
    if (r.label === t.label) { correct++; byStyle[t.style].correct++ } else misses.push({ text: t.text, want: t.label, got: r.label })
    if (polarity(t.text, t.label) === t.polarity) polarityCorrect++
    if (t.label === 'warning_sign' && t.polarity !== 'present' && (r.warning_present || polarity(t.text, t.label) === 'present')) warningErrors++
  }
  for (const s of Object.values(byStyle)) s.pct = Math.round((s.correct / s.total) * 100)
  return { correct, total: TESTSET.length, byStyle, polarityCorrect, warningErrors, misses }
}
let base: Model | null = null
export const baseModel = () => (base ??= train(TRAINING))
