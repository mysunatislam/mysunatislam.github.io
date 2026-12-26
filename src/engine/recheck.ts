import { fmtDate } from './dates'
/** An approval covers one code, one plan and one date range. Any change means: check again. */
export function recheck(a: { code: string; plan: string; ends: string }, v: { code: string; plan: string; visit: string }): string[] {
  if (!/^\d{4}-\d\d-\d\d$/.test(v.visit)) return ['Enter the visit date.']
  const out: string[] = []
  if (v.visit > a.ends) out.push(`The approval ends ${fmtDate(a.ends)}, before the visit on ${fmtDate(v.visit)}.`)
  if (v.code !== a.code) out.push(`The approval is for code ${a.code}, but the order is now ${v.code}.`)
  if (v.plan !== a.plan) out.push('The patient now has a different plan.')
  return out
}
