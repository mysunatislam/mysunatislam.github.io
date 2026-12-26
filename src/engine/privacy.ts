const P: [RegExp, string][] = [
  [/\b\d{3}[- ]\d{2}[- ]\d{4}\b/, 'a social security number'],
  [/\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b/i, 'an email address'],
  [/(?:\+?1[-. ]?)?\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, 'a phone number'],
  [/\b(?:mrn|medical record|record (?:no|number)|member id)\b\W{0,3}[a-z]*\d{4,}/i, 'a record number'],
  [/\b\d{9,}\b/, 'a long ID number'],
]
export const MAX_TEXT = 400
export function checkInput(text: string): { ok: boolean; reason: string } {
  const t = text.trim()
  if (!t) return { ok: false, reason: 'Type a sentence first.' }
  if (t.length > MAX_TEXT) return { ok: false, reason: `Keep it under ${MAX_TEXT} characters.` }
  const hit = P.find(([re]) => re.test(t))
  return hit ? { ok: false, reason: `Synthetic data only. This looks like ${hit[1]}, so it was not saved.` } : { ok: true, reason: '' }
}
