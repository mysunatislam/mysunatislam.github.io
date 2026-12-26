import { CODES, planOf } from '../data/policies'
import type { CaseRecord, LabelledLine } from './types'
/** Draft FHIR R4 Bundle. It is not validated and is never sent anywhere. */
export function buildPacket(rec: CaseRecord, lines: LabelledLine[], attach: number[], signer: string, due: string | null, letter: string[] | null = null) {
  const ref = (t: string) => `${t}/${rec.id}`
  const res = (resourceType: string, body: object) => ({ fullUrl: `urn:firstpass:${resourceType}:${rec.id}`, resource: { resourceType, id: rec.id, ...body } })
  return {
    resourceType: 'Bundle', type: 'collection',
    meta: { tag: [{ system: 'urn:firstpass', code: 'draft', display: 'Draft, not validated' }, { system: 'urn:firstpass', code: 'synthetic', display: 'Synthetic data' }] },
    entry: [
      res('Claim', { status: 'draft', use: 'preauthorization', patient: { display: rec.alias }, created: rec.received_at, insurer: { display: planOf(rec.plan).name }, provider: { display: signer }, priority: { coding: [{ code: rec.urgency === 'urgent' ? 'stat' : 'normal' }] }, insurance: [{ sequence: 1, focal: true, coverage: { reference: ref('Coverage') } }], item: [{ sequence: 1, productOrService: { coding: [{ code: rec.code }], text: CODES[rec.code].name } }], supportingInfo: [{ sequence: 1, category: { text: 'Chart lines' }, valueReference: { reference: ref('DocumentReference') } }], extension: [{ url: 'urn:firstpass:due', valueString: due ?? 'No rule' }] }),
      res('Coverage', { status: 'active', beneficiary: { display: rec.alias }, payor: [{ display: planOf(rec.plan).name }] }),
      res('ServiceRequest', { status: 'active', intent: 'order', code: { text: CODES[rec.code].name, coding: [{ code: rec.code }] }, subject: { display: rec.alias }, requester: { display: rec.doctor } }),
      res('DocumentReference', { status: 'current', description: 'Only the chart lines this request needs', content: lines.filter((l) => attach.includes(l.line_no)).map((l) => ({ attachment: { contentType: 'text/plain', title: `L${l.line_no}: ${l.text}` } })) }),
      ...(letter ? [{ fullUrl: `urn:firstpass:DocumentReference:${rec.id}-letter`, resource: { resourceType: 'DocumentReference', id: `${rec.id}-letter`, status: 'current', description: 'Letter approved by a doctor', content: [{ attachment: { contentType: 'text/plain', title: letter.join(' ') } }] } }] : []),
    ],
  }
}
