import { CASES } from './data/cases.ts'
export const ROUTES: [string, string][] = [
  ['/', 'FirstPass: send it once, send it right'], ['/app', 'Work queue'], ['/app/new', 'New request: need check'], ['/app/letters', 'Letters'], ['/app/clock', 'Deadline clock'], ['/app/appeals', 'Appeals'], ['/app/settings', 'Clinic memory and settings'],
  ['/patient', 'Patient status page'], ['/features', 'Features F1 to F10'], ['/demo-user', 'Demo as Rosa'], ['/demo-admin', 'Demo as Rules Steward'], ['/admin', 'Admin'], ['/admin/rules', 'Rule changes'], ['/admin/ai', 'AI scores and settings'], ['/admin/users', 'Users and roles'],
  ['/data', 'Data'], ['/security', 'Security'], ['/architecture', 'Architecture'], ['/presentation', 'Presentation'], ['/pitchdeck', 'Pitch deck'], ['/audit', 'Audit'], ['/launch', 'Launch'], ['/docs', 'Docs'], ['/prompt', 'The prompt'],
]
export const CASE_ROUTES: [string, string][] = CASES.map((c) => [`/app/cases/${c.id}`, `Case ${c.id}`])
export const ALL_ROUTES = [...ROUTES, ...CASE_ROUTES]
