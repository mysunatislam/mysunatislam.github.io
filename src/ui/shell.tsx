import { Suspense, useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { CalendarClock, FileText, Gavel, ListChecks, Menu, PlusCircle, RotateCcw, Settings, Shield, User, X } from 'lucide-react'
import { can, ROLE_NAME, ROLES, type Action } from '../engine/roles'
import type { Role } from '../engine/types'
import { ALL_ROUTES, CASE_ROUTES, ROUTES } from '../routes'
import { act, clockLabel, loadError, useNotice, useStore, type Lang } from '../store'
import { cx, Loading } from './kit'

const NAV: Record<Lang, Record<string, string>> = {
  en: { queue: 'Queue', new: 'New', clock: 'Clock', appeals: 'Appeals', more: 'More', letters: 'Letters', settings: 'Settings', patient: 'Patient page', admin: 'Admin' },
  es: { queue: 'Lista', new: 'Nueva', clock: 'Plazos', appeals: 'Apelar', more: 'Más', letters: 'Cartas', settings: 'Ajustes', patient: 'Página del paciente', admin: 'Administración' },
  bn: { queue: 'তালিকা', new: 'নতুন', clock: 'সময়সীমা', appeals: 'আপিল', more: 'আরও', letters: 'চিঠি', settings: 'সেটিংস', patient: 'রোগীর পাতা', admin: 'অ্যাডমিন' },
}
const MAIN = [['queue', '/app', ListChecks], ['new', '/app/new', PlusCircle], ['clock', '/app/clock', CalendarClock], ['appeals', '/app/appeals', Gavel]] as const
const SIDE = [...MAIN.slice(0, 2), ['letters', '/app/letters', FileText], ...MAIN.slice(2), ['patient', '/patient', User], ['admin', '/admin', Shield], ['settings', '/app/settings', Settings]] as const

export const TOURS = {
  user: [
    ['/app/cases/PA-101', 'Click "Read the chart". All 5 rules are met, and each one shows its chart line.'],
    ['/app/cases/PA-102', 'Click "Read the chart". Therapy is 10 days short, so Send stays locked and a question is drafted.'],
    ['/app/letters', 'Choose PA-101 and click "Create letter". Then add an unsupported sentence and watch it get blocked.'],
    ['/app/cases/PA-101', 'Click "Sign as doctor (demo)", then "Send (simulated)".'],
    ['/app/appeals', 'Open PA-104 and click "Build appeal". The chart line answers the denial reason.'],
  ],
  admin: [
    ['/admin/rules', 'Click "Open this step", then "Approve 24-hour drug scenario". PA-105 moves to the top of the queue.'],
    ['/audit', 'Your approval is a new row. Click "Verify chain", then "Tamper with a copy".'],
    ['/admin', 'Choose "AI off". Every screen still works by hand.'],
  ],
} as const

/** What a page needs. If the role lacks it, the page says whose view it opens as. */
const NEED: [RegExp, Action][] = [[/^\/app/, 'view_cases'], [/^\/admin\/rules/, 'approve_rule'], [/^\/admin\/users/, 'manage_users'], [/^\/admin/, 'change_ai'], [/^\/audit/, 'view_audit']]
function RoleNote({ path }: { path: string }) {
  const role = useStore((s) => s.role), need = NEED.find(([re]) => re.test(path))?.[1]
  const as = need && !can(role, need) ? (['coordinator', 'admin', 'steward'] as Role[]).find((r) => can(r, need)) : null
  return as ? <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-mist px-3 py-2 text-tealdk"><p className="min-w-0 flex-1">The role "{ROLE_NAME[role]}" cannot use this page, so the demo opens it as "{ROLE_NAME[as]}".</p><button className="btn" onClick={() => act.role(as)}>Switch role</button></div> : null
}
function Tour() {
  const t = useStore((s) => s.tour); const nav = useNavigate()
  if (!t) return null
  const steps = TOURS[t.id]; const go = (i: number) => { act.tour({ id: t.id, step: i }); nav(steps[i][0]) }
  return <aside aria-label="Guided tour" className="mb-5 rounded-xl bg-tealdk p-4 text-white">
    <div className="flex items-start justify-between gap-3"><p><b>Step {t.step + 1} of {steps.length}.</b> {steps[t.step][1]}</p><button aria-label="End tour" className="grid min-h-11 min-w-11 cursor-pointer place-items-center rounded-lg hover:bg-teal" onClick={() => act.tour(null)}><X size={20} aria-hidden /></button></div>
    <div className="mt-2 flex flex-wrap gap-2"><button className="btn" disabled={t.step === 0} onClick={() => go(t.step - 1)}>Back</button><button className="btn" onClick={() => go(t.step)}>Open this step</button>{t.step < steps.length - 1 ? <button className="btn" onClick={() => go(t.step + 1)}>Next step</button> : <button className="btn" onClick={() => act.tour(null)}>Finish</button>}</div>
  </aside>
}
export function Shell() {
  const { pathname } = useLocation(); const role = useStore((s) => s.role), lang = useStore((s) => s.lang), scenario = useStore((s) => s.scenario), ai = useStore((s) => s.ai); const notice = useNotice(); const nav = useNavigate()
  const main = useRef<HTMLElement>(null), first = useRef(true); const n = NAV[lang]
  const path = pathname.replace(/\/+$/, '') || '/'
  useEffect(() => { const t = ALL_ROUTES.find(([p]) => p === path)?.[1] ?? 'Page not found'; document.title = path === '/' ? t : `${t} | FirstPass`; if (first.current) { first.current = false; return } window.scrollTo(0, 0); main.current?.focus({ preventScroll: true }) }, [path])
  const on = (to: string) => (to === '/app' ? path === '/app' || path.startsWith('/app/cases') : path === to || path.startsWith(to + '/'))
  return <div className="min-h-dvh pb-20 lg:pb-0 lg:pl-56">
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
    <header className="border-b border-line bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
        <Link to="/" className="mr-auto inline-flex min-h-11 items-center gap-2 text-lg font-bold text-tealdk no-underline lg:invisible"><img src="/icon.svg" alt="" width="28" height="28" />FirstPass</Link>
        <button className="btn" onClick={() => { act.reset(); }}><RotateCcw size={17} aria-hidden />Reset demo</button>
        <div className="flex w-full gap-2 sm:w-auto"><label className="min-w-0 flex-1 sm:w-52 sm:flex-none"><span className="sr-only">Role</span><select className="field" value={role} onChange={(e) => { act.role(e.target.value as Role); if (e.target.value === 'patient') nav('/patient') }}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_NAME[r]}</option>)}</select></label>
        <label className="min-w-0 flex-1 sm:w-32 sm:flex-none"><span className="sr-only">Language</span><select className="field" value={lang} onChange={(e) => act.lang(e.target.value as Lang)}><option value="en">English</option><option value="es" lang="es">Español</option><option value="bn" lang="bn">বাংলা</option></select></label></div>
      </div>
      <p className="border-t border-line bg-mist px-4 py-1 text-sm text-tealdk sm:px-6">Demo clock: {clockLabel} New York. Synthetic data; nothing is sent.{scenario && <b> Scenario on: proposed 24-hour drug rule.</b>}{ai === 'off' && <b> AI is off.</b>}</p>
    </header>
    <nav aria-label="Main" className="fixed inset-y-0 left-0 hidden w-56 flex-col gap-1 overflow-y-auto bg-tealdk p-3 lg:flex" lang={lang}>
      <Link to="/" className="mb-2 flex min-h-11 items-center px-3 text-lg font-bold text-white no-underline">FirstPass</Link>
      {SIDE.map(([k, to, I]) => <Link key={to} to={to} aria-current={on(to) ? 'page' : undefined} className={cx('flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium text-white no-underline hover:bg-teal', on(to) && 'bg-teal underline')}><I size={19} aria-hidden />{n[k]}</Link>)}
      <div className="mt-3 border-t border-[#2d6877] pt-3">{['/features', '/audit', '/data', '/security', '/architecture', '/docs'].map((p) => <NavLink key={p} to={p} className="flex min-h-11 items-center rounded-lg px-3 text-white no-underline hover:bg-teal">{ROUTES.find((r) => r[0] === p)![1].replace(' F1 to F10', '')}</NavLink>)}</div>
    </nav>
    <main id="main" ref={main} tabIndex={-1} className="mx-auto max-w-6xl px-4 py-5 outline-none sm:px-6"><Tour /><RoleNote path={path} />{loadError && <p role="alert" className="mb-4 rounded-lg bg-amberbg p-3 text-amber">Saved demo data could not be read, so fresh sample data is shown. Nothing else is needed.</p>}<Suspense fallback={<Loading what="Opening the page" />}><Outlet /></Suspense></main>
    <footer id="all-pages" className="mt-8 border-t border-line bg-white px-4 py-6 sm:px-6">
      <nav aria-label="All pages" className="flex flex-wrap gap-x-5">{ROUTES.map(([p, t]) => <Link key={p} to={p} className="tlink">{p === '/' ? 'Home' : t}</Link>)}</nav>
      <details className="mt-1"><summary className="tlink cursor-pointer">All 18 case pages</summary><div className="flex flex-wrap gap-x-5">{CASE_ROUTES.map(([p, t]) => <Link key={p} to={p} className="tlink">{t}</Link>)}</div></details>
      <p className="mt-3 text-sm text-soft">Synthetic demo data. Not affiliated with CMS, the AMA or any health plan. Not medical or legal advice.</p>
    </footer>
    <nav aria-label="Phone" lang={lang} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white lg:hidden">
      {MAIN.map(([k, to, I]) => <Link key={to} to={to} aria-current={on(to) ? 'page' : undefined} className={cx('flex min-h-14 flex-col items-center justify-center text-[13px] font-semibold text-teal no-underline', on(to) && 'bg-mist underline')}><I size={20} aria-hidden />{n[k]}</Link>)}
      <a href="#all-pages" className="flex min-h-14 flex-col items-center justify-center text-[13px] font-semibold text-teal no-underline"><Menu size={20} aria-hidden />{n.more}</a>
    </nav>
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-30 flex justify-center lg:bottom-6">{notice && <p className="rounded-lg bg-tealdk px-4 py-3 text-white shadow-lg">{notice}</p>}</div>
  </div>
}
