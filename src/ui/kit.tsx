import { useEffect, useId, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, CircleHelp, Clock, Copy, Info, X } from 'lucide-react'
import type { Result, Step } from '../engine/types'
import { say } from '../store'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')
export function Page({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return <><h1 className="h1">{title}</h1>{lead && <p className="lead">{lead}</p>}<div className="mt-5 space-y-5">{children}</div></>
}
export function Card({ title, children, className, id }: { title?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return <section className={cx('card min-w-0', className)} id={id}>{title && <h2 className="h2 mb-3">{title}</h2>}{children}</section>
}
type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'none'
const TONE: Record<Tone, string> = { ok: 'bg-okbg text-ok', warn: 'bg-amberbg text-amber', bad: 'bg-redbg text-red', info: 'bg-mist text-teal', none: 'bg-[#eef1f2] text-soft' }
export const Badge = ({ tone = 'none', children }: { tone?: Tone; children: ReactNode }) => <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-semibold', TONE[tone])}>{children}</span>
export function Note({ tone = 'info', title, children, live }: { tone?: Tone; title?: string; children?: ReactNode; live?: boolean }) {
  const I = tone === 'ok' ? Check : tone === 'info' || tone === 'none' ? Info : AlertTriangle
  return <div className={cx('flex gap-3 rounded-lg p-3', TONE[tone])} role={live ? 'status' : undefined}><I size={20} className="mt-0.5 shrink-0" aria-hidden /><div className="min-w-0">{title && <p className="font-bold">{title}</p>}{children}</div></div>
}
export function ResultBadge({ r }: { r: Result }) {
  return r === 'met' ? <Badge tone="ok"><Check size={15} aria-hidden />Met</Badge> : r === 'not_met' ? <Badge tone="warn"><X size={15} aria-hidden />Not met</Badge> : <Badge><CircleHelp size={15} aria-hidden />Not found</Badge>
}
export const Due = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center gap-1 font-semibold text-amber"><Clock size={16} aria-hidden />{children}</span>
export function CopyBtn({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false)
  return <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); say('Copied.'); setTimeout(() => setOk(false), 2000) } catch { say('Copy was blocked by the browser. Select the text and copy it by hand.') } }}><Copy size={17} aria-hidden />{ok ? 'Copied' : label}</button>
}
export function Empty({ title, children }: { title: string; children: ReactNode }) { return <div className="rounded-lg border border-dashed border-[#7b9198] p-5 text-center"><p className="font-semibold">{title}</p><div className="mt-1 text-soft">{children}</div></div> }
export const Loading = ({ what = 'Loading' }: { what?: string }) => <p role="status" className="p-4 text-soft">{what}. This should take a second.</p>
export const Pre = ({ children, label }: { children: string; label: string }) => <pre tabIndex={0} aria-label={label} className="max-h-96 overflow-auto rounded-lg bg-tealdk p-3 text-[13px] leading-relaxed whitespace-pre-wrap text-white">{children}</pre>
/** "Why?" shows the audit record behind a result. */
export function Why({ steps, agent, extra, input, rules }: { steps?: Step[]; agent: string; extra?: unknown; input?: string; rules?: string[] }) {
  const [open, setOpen] = useState(false); const id = useId()
  const s = steps?.find((x) => x.agent === agent)
  return <div><button className="inline-flex min-h-11 cursor-pointer items-center px-1 font-semibold text-teal underline underline-offset-2" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Why?</button>
    {open && <div id={id} className="mb-2">{s || extra ? <Pre label="Step record">{JSON.stringify({ agent, input_id: s?.input_id ?? input, output: extra ?? s?.output, confidence: (extra as { confidence?: number })?.confidence ?? s?.confidence ?? null, rule_ids: s?.rule_ids ?? rules ?? [], ms: s?.ms ?? null, approved_by: s?.approved_by ?? null }, null, 1)}</Pre> : <p className="text-soft">Read the chart first. The record is written then.</p>}</div>}</div>
}
export function useJson<T>(url: string) {
  const [d, setD] = useState<{ data: T | null; err: boolean; loading: boolean }>({ data: null, err: false, loading: true })
  const [n, setN] = useState(0)
  useEffect(() => { let on = true; setD((x) => ({ ...x, loading: true })); fetch(url, { cache: 'no-store' }).then((r) => { if (!r.ok) throw 0; return r.json() }).then((data) => on && setD({ data, err: false, loading: false })).catch(() => on && setD({ data: null, err: true, loading: false })); return () => { on = false } }, [url, n])
  return { ...d, retry: () => setN(n + 1) }
}
export interface TestResults {
  unit?: { ranAt: string; passed: number; failed: number; total: number; tests: { name: string; status: string }[] } | null
  eval?: { correct: number; total: number; byStyle: Record<string, { correct: number; total: number; pct: number }>; polarityCorrect: number; warningErrors: number; leaveOneOut: { correct: number; total: number } } | null
  redteam?: { id: number; name: string; refused: boolean; detail: string }[] | null
  smoke?: { ranAt: string; target: string; commit: string; browser: string; routes: { checked: number; ok: number }; consoleErrors: number; axe: { pages: number; violations: number }; claims: Record<string, { status: 'pass' | 'fail'; detail: string }> } | null
}
export function Bars({ rows, max, unit = '' }: { rows: { name: string; v: number; note?: string; amber?: boolean }[]; max: number; unit?: string }) {
  return <div className="space-y-3">{rows.map((r) => <div key={r.name}><div className="flex justify-between gap-3"><span>{r.name}</span><span className="font-semibold tabular-nums">{r.note ?? `${r.v}${unit}`}</span></div>
    <svg className="mt-1 block h-4 w-full" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden><rect width="100" height="10" rx="1" fill="#e6eff1" /><rect width={Math.max(0.6, (r.v / max) * 100)} height="10" rx="1" fill={r.amber ? '#c98a1b' : '#0F4C5C'} /></svg></div>)}</div>
}
