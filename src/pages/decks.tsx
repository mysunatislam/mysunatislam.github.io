import { useEffect, useState, type ReactNode } from 'react'
import { Card, CopyBtn, Page, Badge, Bars } from '../ui/kit'
interface Slide { t: string; b: ReactNode; n: string }
const P = () => <p><Badge tone="warn">Projection: every figure on this slide</Badge></p>
const Ul = ({ x }: { x: ReactNode[] }) => <ul className="list-disc space-y-2 pl-6">{x.map((i, k) => <li key={k}>{i}</li>)}</ul>
function Deck({ slides, name }: { slides: Slide[]; name: string }) {
  const [i, setI] = useState(0); const go = (d: number) => setI((x) => Math.min(slides.length - 1, Math.max(0, x + d)))
  useEffect(() => { const f = (e: KeyboardEvent) => { if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [])
  const s = slides[i]
  return <Page title={name} lead="Use the left and right arrow keys, or the buttons.">
    <section aria-live="polite" aria-label={`Slide ${i + 1} of ${slides.length}`} className="min-h-[340px] rounded-xl bg-white p-5 outline-1 outline-line sm:p-10"><p className="text-sm font-semibold text-soft">{i + 1} of {slides.length}</p><h2 className="mt-1 text-2xl font-bold text-tealdk sm:text-4xl">{s.t}</h2><div className="mt-5 max-w-[75ch] text-lg">{s.b}</div></section>
    <div className="flex gap-2"><button className="btn" disabled={i === 0} onClick={() => go(-1)}>Previous</button><button className="btn-p" disabled={i === slides.length - 1} onClick={() => go(1)}>Next</button></div>
    <Card title="Speaker notes"><p>{s.n}</p></Card>
  </Page>
}
const Y: [number, string, string, string, string, number][] = [[1, '120', '$0.22M', '0', '$0.22M', 0.22], [2, '1,500', '$2.70M', '0.4M: $0.20M', '$2.90M', 2.9], [3, '8,000', '$14.40M', '2.4M: $1.20M', '$15.60M', 15.6], [4, '24,000', '$43.20M', '9M: $4.50M', '$47.70M', 47.7], [5, '50,000', '$90.00M', '20M: $10.00M', '$100.00M', 100]]
export const Presentation = () => <Deck name="Presentation" slides={[
  { t: 'Send it once. Send it right.', b: <p>FirstPass is a prior authorization copilot for small clinics. Every rule shown. Every fact cited. A person signs.</p>, n: 'Start with Rosa. She is a made-up coordinator for six bone and joint doctors in Queens. Her week is full of forms.' },
  { t: 'The problem', b: <Ul x={['A doctor averages 40 requests a week, taking 13 hours (AMA, 2025).', 'Six doctors: 240 requests and 78 hours a week.', '26% of doctors say prior authorization has led to a serious adverse event (AMA, 2025).']} />, n: 'The time is one cost. The wait for the patient is the bigger one.' },
  { t: 'Why it goes wrong', b: <Ul x={['The fact is in the chart but not in the request.', 'Staff cannot see which rule and deadline apply.', 'An appeal starts from a blank page. Only 11.5% of denials are appealed, yet 80.7% of those win (KFF, 2024).']} />, n: 'Say these in order. The first cause is the one we fix first.' },
  { t: 'Live: 5 of 5, and 4 of 5', b: <p>PA-101 meets all five rules. PA-102 is the same order with 32 days of therapy, so it is 10 days short and Send stays locked.</p>, n: 'Open PA-101 and click "Read the chart". Click a criterion to light up its chart line. Then open PA-102.' },
  { t: 'What the AI does', b: <Ul x={['A small model reads each sentence and gives it one of eight labels.', 'Plain code decides "denies" and "rule out", dates and deadlines.', 'No result can say "Met" without a chart line.']} />, n: 'Open PA-103. "Denies saddle numbness" is marked Absent. That is what keyword search gets wrong.' },
  { t: 'The Guard', b: <Ul x={['Blocks a sentence with no source.', "Blocks another patient's line, a changed code or a false urgent.", 'Treats a command in the chart as plain text.']} />, n: 'Open Letters. Create the PA-101 letter, then add an unsupported sentence. It turns red and Approve locks.' },
  { t: 'When the plan says no', b: <p>PA-104 was denied for "no record of 3 months of non-surgical care". Chart line L4 shows 98 days. The appeal is due Wed 10 Mar 2027.</p>, n: 'Open Appeals and click "Build appeal". The reason and the chart line sit side by side.' },
  { t: 'What is real today', b: <Ul x={['Live: reading, rules, dates, letters, audit log and three patient languages.', 'Simulated: sending and plan answers.', 'Next: an 8-week pilot with 3 clinics in Queens. The 8-minute target is not proven yet.']} />, n: 'Be plain about limits. The data is synthetic and the training set is small. The pilot will measure time per request.' },
]} />
export const PitchDeck = () => <Deck name="Pitch deck" slides={[
  { t: '1. Problem', b: <Ul x={['13 hours per doctor each week goes to prior authorization (AMA, 2025).', 'Plans denied 4.1 million Medicare Advantage requests in 2024, 7.7% of the total (KFF).', '80.7% of appealed denials were overturned, but only 11.5% were appealed.']} />, n: 'Many denials are wins that nobody asked for.' },
  { t: '2. Why now', b: <Ul x={['Since 1 January 2026: 7-day decisions, 72 hours if urgent, with a specific reason.', 'From 1 January 2027: plans must offer electronic prior authorization interfaces (CMS-0057-F).', 'Clinics need software that can use both.']} />, n: 'The rules changed the plan side. Small clinics have no matching tool.' },
  { t: '3. Product', b: <p>FirstPass checks the need, finds each fact in the chart, shows the gap, tracks the deadline and builds the appeal. A doctor signs every request.</p>, n: 'Offer the live demo here. It takes five clicks.' },
  { t: '4. AI', b: <Ul x={['The model only labels sentences. It never decides a rule, a date or a "Met".', 'It must pass 36 of 40 unseen sentences, with zero false warning signs.', 'Ten attacks are tested on every build. See the live scores at /audit.']} />, n: 'The score is on synthetic sentences. Say that before anyone asks.' },
  { t: '5. Market path', b: <Ul x={['Local: 3 clinics and 15 doctors in Queens, 8 weeks, lumbar and knee requests, three languages.', 'National: rule packs for New York, Texas, California and Florida, then imaging, heart and cancer.', 'Global: only the rules, language pack and connector change.', 'Saudi Arabia: NPHIES; Arabic, English; SAR; data in the Kingdom under PDPL.', 'UAE: eClaimLink in Dubai; Arabic, English; AED; health data kept in the UAE.', 'India: National Health Claims Exchange; Hindi, English; INR; DPDP Act; Indian region.']} />, n: 'Prove it in one area of care and one city before going wide.' },
  { t: '6. Model', b: <><P /><Ul x={['The clinic pays $150 per doctor a month, $1,800 a year.', 'Later, software partners pay $0.50 per structured packet.', 'A 6-doctor clinic saves 46 hours a week. At $28 an hour (assumption) that is $1,288, against about $208 in price.', 'Half the saving still covers the price three times.', 'Cost to serve per doctor a year (assumption): support $180, hosting and AI $120, onboarding $90, compliance and security $60. Total $450, so gross margin is 75%.', 'Patients never pay. Plans cannot buy influence over results.']} /></>, n: 'The hourly rate and costs are assumptions. The pilot will replace them.' },
  { t: '7. Five years', b: <><P /><table className="tbl stack mt-3"><thead><tr><th>Year</th><th>Doctors</th><th>Subscriptions</th><th>Partner packets</th><th>Revenue</th></tr></thead><tbody>{Y.map((r) => <tr key={r[0]}><td className="font-bold">Year {r[0]}</td><td data-l="Doctors">{r[1]}</td><td data-l="Subscriptions">{r[2]}</td><td data-l="Partner packets">{r[3]}</td><td data-l="Revenue" className="font-bold">{r[4]}</td></tr>)}</tbody></table><div className="mt-4 text-base"><Bars max={100} rows={Y.map((r) => ({ name: `Year ${r[0]}`, v: r[5], note: r[4] }))} /></div><p className="mt-4">Slower case, with half the doctors and packets: $50M in year 5.</p><p className="mt-2">What must be true: about 1 in 20 US doctors by year 5, sold mostly through billing companies and chart-system marketplaces.</p></>, n: 'This needs about 1 in 20 US doctors by year 5. Clinic-by-clinic selling cannot reach that. Billing companies and chart-system marketplaces must.' },
  { t: '8. Launch', b: <><P /><Ul x={['Weeks 1 to 2: 10 doctors in 2 clinics, set up by hand, next 20 requests free.', 'Weeks 3 to 6: 30 doctors by referral, one free month each.', 'Weeks 7 to 12: 60 doctors through three billing companies.', 'Stop a channel that costs more than $300 per active doctor.']} /></>, n: 'We have no customers yet. These are plans, not results.' },
  { t: '9. Risks', b: <dl className="space-y-3">{[['Chart systems and plans build their own', 'Work across every plan and chart system, and sell through them as a partner.'], ['Rules change and remove prior authorization', 'Rules are data, so updates are quick. Appeals, referrals and records requests use the same engine.'], ['A privacy incident', 'Send only needed lines, keep data in region, sign agreements and test the Guard on every build.'], ['Slow clinic sales', 'Sell through billing companies, who feel the same pain across many clinics.']].map(([a, b]) => <div key={a}><dt className="font-bold">{a}</dt><dd>{b}</dd></div>)}</dl>, n: 'The first risk is the biggest. Being neutral across plans is the defence.' },
  { t: '10. Ask', b: <Ul x={['Three Queens clinics for an 8-week pilot.', 'One billing company as a design partner.', 'A HIPAA and Medicare rules adviser to check our rule records.', 'We will publish the pilot result, good or bad: minutes per request, missed deadlines and appeals won.']} />, n: 'End with the measure: 19.5 minutes down to 8. We will show the real number.' },
]} />

const POST = `Send it once. Send it right.

A prior authorization request often fails because the fact is in the chart but not in the request.

FirstPass reads the chart, checks each rule and shows what is missing before you send. Every sentence points to a chart line. A doctor signs. If the plan says no, it builds the appeal from the same lines.

The demo is free, needs no sign-up and uses made-up cases:
https://mysunatislam.github.io/

We are looking for 3 clinics in Queens for an 8-week pilot.`
const MAIL = `Subject: Fewer resubmitted prior auth requests for your clinics

Hello,

Your team sees the same problem in many clinics: a request goes out, and the plan writes back for a therapy date that was in the chart all along.

FirstPass checks a request before it goes out. It shows each rule, the chart line that meets it and what is missing. It also shows the legal deadline and drafts the appeal.

Would you look at a 5-minute demo with one of your clinics in mind? It uses made-up cases only, so there is nothing to install or sign:
https://mysunatislam.github.io/demo-user/

If it helps, we would like to run an 8-week pilot with you and measure minutes per request.

Thank you,
The FirstPass team`
const SCRIPT = `0:00 "This is a request for a back scan. The plan has five rules."
0:05 Open PA-102. Click "Read the chart".
0:09 "Four of five are met. Therapy is 10 days short. FirstPass will not let us send it, and it has written the question for the doctor."
0:15 Open PA-101. Click "Read the chart", then the therapy rule. "All five are met. Here is the exact line in the chart."
0:21 Click "Sign as doctor (demo)", then "Send (simulated)". "A doctor signs. The plan must answer by Tuesday 12 January."
0:26 "Send it once. Send it right."`
export function Launch() {
  return <Page title="Launch" lead={<>Our message: <b>"Send it once. Send it right."</b> These are plans. We have no customers or results to report yet.</>}>
    {[['Launch post', POST], ['Email to billing companies', MAIL], ['30-second demo script', SCRIPT]].map(([t, x]) => <Card key={t} title={t}><p className="whitespace-pre-wrap">{x}</p><div className="mt-3"><CopyBtn text={x} label={`Copy ${t.toLowerCase().replace('email to billing companies', 'email').replace('30-second demo ', '')}`} /></div></Card>)}
    <Card title="Channel plan"><table className="tbl stack"><thead><tr><th>Channel</th><th>Owner</th><th>Each week</th><th>Cost (plan)</th><th>It works if</th></tr></thead><tbody>{[['Medical billing companies', 'Founder', 'Write to 10, demo to 3', '$150 a week', '1 signed partner by week 7, each bringing 20 doctors'], ['Clinic manager groups in Queens', 'Clinic lead', 'Visit 1 group, help 2 clinics with a real denial letter', '$80 a week', '2 pilot clinics by week 2'], ['Chart-system marketplaces', 'Engineer', 'Move 1 listing step forward', '$100 a week', '1 listing accepted by month 6']].map((r) => <tr key={r[0]}><td className="font-semibold">{r[0]}</td><td data-l="Owner">{r[1]}</td><td data-l="Each week">{r[2]}</td><td data-l="Cost">{r[3]}</td><td data-l="It works if">{r[4]}</td></tr>)}</tbody></table></Card>
    <Card title="First 100 doctors"><ol className="space-y-3"><li><b>Weeks 1 to 2: 10 doctors.</b> Two clinics, set up by hand. Their next 20 requests are free.</li><li><b>Weeks 3 to 6: 30 doctors.</b> By referral, with one free month each.</li><li><b>Weeks 7 to 12: 60 doctors.</b> Through three billing companies.</li></ol><p className="mt-3">We stop a channel if it costs more than $300 per active doctor.</p></Card>
  </Page>
}
