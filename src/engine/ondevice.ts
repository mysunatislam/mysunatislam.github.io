import { DIAGNOSIS } from './guard'
/** The browser's built-in model, if there is one, may reword one non-clinical line. It gets no chart text. */
interface LM { availability(): Promise<string>; create(): Promise<{ prompt(t: string): Promise<string>; destroy?(): void }> }
export const CLOSING = 'Thank you for reviewing this request. Please call the clinic with any question.'
export const safeClosing = (t: string) => t.length > 10 && t.length < 160 && !/\d|\[|patient|chart|urgent|therap|pain|scan/i.test(t) && !DIAGNOSIS.test(t)
export async function closingLine(limitMs = 3000): Promise<{ text: string; mode: 'on-device' | 'template' }> {
  const lm = (globalThis as { LanguageModel?: LM }).LanguageModel
  const fallback = { text: CLOSING, mode: 'template' as const }
  if (!lm) return fallback
  const work = (async () => {
    if ((await lm.availability()) !== 'available') return fallback
    const s = await lm.create(); const t = (await s.prompt(`Rewrite in one short, polite sentence. Add no facts: "${CLOSING}"`)).trim(); s.destroy?.()
    return safeClosing(t) ? { text: t, mode: 'on-device' as const } : fallback
  })().catch(() => fallback)
  return Promise.race([work, new Promise<typeof fallback>((r) => setTimeout(() => r(fallback), limitMs))])
}
