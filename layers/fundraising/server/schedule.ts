// HMRC's Gift Aid schedule for a claim (FR-26, rule C2): one row a gift, or one row for small gifts
// aggregated, in the columns and formats of HMRC's schedule spreadsheet. Built when asked for, never stored.
import { all } from '#kit'

export interface ScheduleRow {
  row: number
  donationId: string | null
  title: string | null
  firstName: string | null
  lastName: string | null
  house: string | null
  postcode: string | null
  aggregated: boolean
  gifts: number
  date: string
  amountMinor: number
}

export interface Schedule {
  rows: ScheduleRow[]
  earliest: string | null
  adjustment: { count: number, taxMinor: number }
}

interface LineRow { donationId: string, kind: string, amountMinor: number, taxMinor: number, aggregate: number | null, receivedOn: string, title: string | null, firstName: string, lastName: string, house: string, postcode: string | null, overseas: number }

const OVERSEAS = 'X' // not-policy: HMRC's postcode for a donor living abroad

/** The claim's schedule rows in date order, the earliest gift's date, and the adjustment box's figure. */
export async function scheduleOf(claimId: string): Promise<Schedule> {
  const lines = await all<LineRow>(
    `SELECT l.donation_id AS donationId, l.kind, l.amount_minor AS amountMinor, l.tax_minor AS taxMinor, l.aggregate, d.received_on AS receivedOn,
       c.title, c.first_name AS firstName, c.last_name AS lastName, c.house, c.postcode, c.overseas
      FROM fundraising_claim_lines l JOIN fundraising_donations d ON d.id = l.donation_id JOIN fundraising_declarations c ON c.id = l.declaration_id
      WHERE l.claim_id = ? ORDER BY d.received_on, d.id`, claimId)
  const rows: ScheduleRow[] = []
  const groups = new Map<number, ScheduleRow>()
  for (const l of lines.filter(x => x.kind === 'claim')) {
    if (l.aggregate === null) {
      rows.push({ row: 0, donationId: l.donationId, title: l.title, firstName: l.firstName, lastName: l.lastName, house: l.house, postcode: l.overseas ? OVERSEAS : l.postcode, aggregated: false, gifts: 1, date: l.receivedOn, amountMinor: l.amountMinor })
      continue
    }
    const group = groups.get(l.aggregate)
    if (group) Object.assign(group, { gifts: group.gifts + 1, date: l.receivedOn, amountMinor: group.amountMinor + l.amountMinor })
    else groups.set(l.aggregate, { row: 0, donationId: null, title: null, firstName: null, lastName: null, house: null, postcode: null, aggregated: true, gifts: 1, date: l.receivedOn, amountMinor: l.amountMinor })
  }
  rows.push(...groups.values())
  rows.sort((a, b) => a.date.localeCompare(b.date)).forEach((r, i) => (r.row = i + 1))
  const adjusted = lines.filter(x => x.kind === 'adjustment')
  return { rows, earliest: lines[0]?.receivedOn ?? null, adjustment: { count: adjusted.length, taxMinor: -adjusted.reduce((s, l) => s + l.taxMinor, 0) } }
}

const HEADINGS = ['Title', 'First name or initial', 'Last name', 'House name or number', 'Postcode', 'Aggregated donations', 'Sponsored event', 'Donation date', 'Amount']

// A cell a spreadsheet would read as a formula starts with a quote mark instead.
function cell(value: string | null): string {
  const text = value ?? ''
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** dd/mm/yy, as HMRC's schedule takes a date. */
export const scheduleDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(2, 4)}` // not-policy: the parts of an ISO date

/** Two decimals and no pound sign. */
export const scheduleAmount = (minor: number) => `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}` // not-policy: pence in a pound

/** The rows as CSV, in HMRC's column order, to paste into HMRC's schedule spreadsheet. */
export function scheduleCsv(schedule: Schedule): string {
  const lines = [HEADINGS.map(cell).join(',')]
  for (const r of schedule.rows) {
    lines.push([r.title, r.firstName, r.lastName, r.house, r.postcode, r.aggregated ? 'Aggregated donations' : null, null, scheduleDate(r.date), scheduleAmount(r.amountMinor)].map(cell).join(','))
  }
  return `${lines.join('\r\n')}\r\n`
}
