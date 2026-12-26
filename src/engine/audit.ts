import type { AuditRow } from './types'
const K = new Uint32Array(64), H0 = new Uint32Array(8)
{ let n = 2, i = 0
  while (i < 64) { let p = true; for (let j = 2; j * j <= n; j++) if (n % j === 0) { p = false; break }
    if (p) { if (i < 8) H0[i] = (Math.sqrt(n) % 1) * 2 ** 32; K[i++] = (Math.cbrt(n) % 1) * 2 ** 32 } n++ } }
/** SHA-256, small and synchronous. Checked against Node's crypto in the unit tests. */
export function sha256(s: string): string {
  const b = new TextEncoder().encode(s), len = (((b.length + 8) >> 6) + 1) * 64, m = new Uint8Array(len)
  m.set(b); m[b.length] = 0x80
  const dv = new DataView(m.buffer); dv.setUint32(len - 4, b.length * 8); dv.setUint32(len - 8, Math.floor(b.length / 2 ** 29))
  const h = H0.slice(), w = new Uint32Array(64), r = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(c, 17) ^ r(c, 19) ^ (c >>> 10)) }
    let [a, b2, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b2) ^ (a & c) ^ (b2 & c))) | 0
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b2; b2 = a; a = (t1 + t2) | 0
    }
    ;[a, b2, c, d, e, f, g, hh].forEach((v, i) => (h[i] = h[i] + v))
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('')
}
export const GENESIS = '0'.repeat(64)
const body = (r: Omit<AuditRow, 'hash'>) => JSON.stringify([r.seq, r.at, r.actor, r.action, r.before, r.after])
export function appendRow(log: AuditRow[], e: { at: string; actor: string; action: string; before?: string; after?: string }): AuditRow[] {
  const last = log[log.length - 1]
  const row = { seq: (last?.seq ?? 0) + 1, at: e.at, actor: e.actor, action: e.action, before: e.before ?? '', after: e.after ?? '', prev_hash: last?.hash ?? GENESIS }
  return [...log, { ...row, hash: sha256(row.prev_hash + body(row)) }]
}
export function verifyChain(log: AuditRow[]): { ok: boolean; badSeq: number | null } {
  let prev = GENESIS
  for (let i = 0; i < log.length; i++) {
    const r = log[i]
    if (r.seq !== i + 1 || r.prev_hash !== prev || r.hash !== sha256(prev + body(r))) return { ok: false, badSeq: r.seq }
    prev = r.hash
  }
  return { ok: true, badSeq: null }
}
