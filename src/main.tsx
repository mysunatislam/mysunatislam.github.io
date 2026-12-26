import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/hind-siliguri/bengali-400.css'
import '@fontsource/hind-siliguri/bengali-600.css'
import '@fontsource/hind-siliguri/bengali-700.css'
import './index.css'
import { Component, lazy, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Shell } from './ui/shell'
import { act } from './store'
const work = () => import('./pages/work'), info = () => import('./pages/info'), decks = () => import('./pages/decks'), admin = () => import('./pages/admin')
type Mod = Record<string, React.ComponentType>
/** After a new deploy, an open page may ask for a file that is gone. Reload once, then show the error page. */
const pick = (m: () => Promise<unknown>, k: string) => lazy(async () => {
  try { const mod = (await m()) as Mod; try { sessionStorage.removeItem('fp.reload') } catch { /* storage blocked */ } return { default: mod[k] } } catch (e) {
    let tried = true; try { tried = !!sessionStorage.getItem('fp.reload'); sessionStorage.setItem('fp.reload', '1') } catch { /* storage blocked */ }
    if (!tried) { location.reload(); return new Promise<never>(() => {}) }
    throw e
  }
})
const P: [string, () => Promise<unknown>, string][] = [
  ['/', info, 'Landing'], ['/app', work, 'Queue'], ['/app/new', work, 'NewRequest'], ['/app/cases/:id', work, 'CasePage'], ['/app/letters', work, 'Letters'], ['/app/clock', work, 'ClockPage'], ['/app/appeals', work, 'Appeals'], ['/app/settings', work, 'SettingsPage'], ['/patient', work, 'PatientPage'],
  ['/features', info, 'Features'], ['/demo-user', info, 'DemoUser'], ['/demo-admin', info, 'DemoAdmin'], ['/data', info, 'DataPage'], ['/security', info, 'Security'], ['/architecture', info, 'Architecture'], ['/docs', info, 'Docs'], ['/prompt', info, 'PromptPage'], ['/launch', decks, 'Launch'], ['/presentation', decks, 'Presentation'], ['/pitchdeck', decks, 'PitchDeck'],
  ['/admin', admin, 'AdminHome'], ['/admin/rules', admin, 'Rules'], ['/admin/ai', admin, 'AiPage'], ['/admin/users', admin, 'Users'], ['/audit', admin, 'Audit'], ['*', info, 'NotFound'],
]
class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? <main className="p-6"><h1 className="h1">This page could not open</h1><p className="lead">Your sample data may be damaged. Reset the demo, then try again.</p><button className="btn-p mt-4" onClick={() => { act.reset(); location.reload() }}>Reset demo and reload</button></main> : this.props.children }
}
createRoot(document.getElementById('root')!).render(<StrictMode><Boundary><BrowserRouter><Routes><Route element={<Shell />}>{P.map(([p, m, k]) => { const C = pick(m, k); return <Route key={p} path={p} element={<C />} /> })}</Route></Routes></BrowserRouter></Boundary></StrictMode>)
