export const CLINIC_TZ = 'America/New_York'
export const DEMO_NOW = '2027-01-05T15:00:00.000Z' // Tue 5 Jan 2027, 10:00 New York
const DAY = 86400000

function parts(ms: number, tz: string) {
  const o: Record<string, number> = {}
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms))
    if (p.type !== 'literal') o[p.type] = +p.value
  return o
}
/** Local wall time in a zone to a UTC ISO string. Handles clock changes. */
export function localToUtc(date: string, time = '00:00', tz = CLINIC_TZ): string {
  const want = Date.parse(`${date}T${time}:00Z`)
  let guess = want
  for (let i = 0; i < 3; i++) {
    const p = parts(guess, tz)
    guess += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  }
  return new Date(guess).toISOString()
}
export function localDate(iso: string, tz = CLINIC_TZ): string {
  const p = parts(Date.parse(iso), tz)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}
export function localTime(iso: string, tz = CLINIC_TZ): string {
  const p = parts(Date.parse(iso), tz)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY)
/** New York public holidays that fall in the demo period. */
export const HOLIDAYS = ['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-12', '2027-02-15', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-02', '2027-11-11', '2027-11-25', '2027-12-24']
export function addBusinessDays(date: string, n: number): string {
  let d = date
  while (n > 0) {
    d = addDays(d, 1)
    const wd = new Date(d + 'T00:00:00Z').getUTCDay()
    if (wd !== 0 && wd !== 6 && !HOLIDAYS.includes(d)) n--
  }
  return d
}
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function fmtDate(date: string, year = true): string {
  const d = new Date(date + 'T00:00:00Z')
  return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}${year ? ' ' + d.getUTCFullYear() : ''}`
}
export const fmtStamp = (iso: string, year = true) => `${fmtDate(localDate(iso), year)} ${localTime(iso)}`

const MON: Record<string, number> = Object.fromEntries(MO.map((m, i) => [m.toLowerCase(), i + 1]))
const iso = (y: number, m: number, d: number): string | null => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return m >= 1 && m <= 12 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}
/** Dates written in a chart line, in order. "2 Nov to 4 Dec 2026" borrows the later year. */
export function parseDates(text: string): string[] {
  const found: { d: number; m: number; y: number | null }[] = []
  const re = /\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b|\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/gi
  for (const x of text.matchAll(re)) {
    if (x[1]) found.push({ y: +x[1], m: +x[2], d: +x[3] })
    else if (x[4]) found.push({ m: +x[4], d: +x[5], y: +x[6] < 100 ? 2000 + +x[6] : +x[6] })
    else if (x[7]) found.push({ d: +x[7], m: MON[x[8].toLowerCase()], y: x[9] ? +x[9] : null })
    else found.push({ d: +x[11], m: MON[x[10].toLowerCase()], y: x[12] ? +x[12] : null })
  }
  for (let i = found.length - 2; i >= 0; i--)
    if (found[i].y === null && found[i + 1].y !== null) found[i].y = found[i + 1].y! - (found[i].m > found[i + 1].m ? 1 : 0)
  return found.filter((f) => f.y !== null).map((f) => iso(f.y!, f.m, f.d)).filter((s): s is string => !!s)
}
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }
/** A stated length of care, in days: "x6 wks", "six weeks", "3 months" (30 days each). */
export function parseDuration(text: string): number | null {
  const m = text.match(/(?:\bx\s*)?\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(days?|weeks?|wks?|months?|mos?)\b/i) ?? text.match(/\bx(\d{1,3})\s*(days?|weeks?|wks?|months?|mos?)\b/i)
  if (!m) return null
  const n = NUM[m[1].toLowerCase()] ?? +m[1]
  return /^d/i.test(m[2]) ? n : /^w/i.test(m[2]) ? n * 7 : n * 30
}
