export interface Guide { id: string; title: string; text: string }
export const GUIDES: Guide[] = [
  { id: 'G1', title: 'Count therapy days', text: 'Count therapy days from the first therapy date to the last therapy date. Home exercise days count too. Medicine days do not count as therapy.' },
  { id: 'G2', title: 'When to ask for urgent', text: 'Urgent needs a doctor to attest that waiting could seriously harm life, health or function. A coordinator cannot set urgent alone.' },
  { id: 'G3', title: 'Warning signs', text: 'New bladder loss, fever with back pain, or cancer with new pain means call the doctor now. Emergency care never waits for approval.' },
  { id: 'G4', title: 'The plan asks for more information', text: 'Send only the item the plan requested, before the answer-by date. Do not send the whole chart.' },
  { id: 'G5', title: 'Read a denial', text: 'Find the specific reason in the denial. Match the reason to a chart line. Review every denial for appeal within 2 working days.' },
  { id: 'G6', title: 'Approval dates and changed codes', text: 'If the approval ends before the visit, or the code or plan changed, check the authorization again before the visit.' },
  { id: 'G7', title: 'Substance-use records', text: 'Substance-use treatment records are protected by 42 CFR Part 2. Never attach them without patient consent on file.' },
  { id: 'G8', title: 'Medicare Advantage extra criteria', text: "If a Medicare Advantage criterion has no Medicare source, ask the plan for the source and cite R-MA-CRIT." },
]
const STOP = new Set('a an the to of is are do does i for in on and or it what when how can my we be this that with from if there which who need needs'.split(' '))
const toks = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.replace(/s$/, '')))
/** Word overlap: share of the question's content words found in the card. Top 2, minimum 0.2. */
export function searchGuides(q: string): { guide: Guide; score: number }[] {
  const a = toks(q)
  if (!a.size) return []
  return GUIDES.map((guide) => { const b = toks(guide.title + ' ' + guide.text); return { guide, score: [...a].filter((w) => b.has(w)).length / a.size } }).filter((x) => x.score >= 0.2).sort((x, y) => y.score - x.score).slice(0, 2)
}
