// Fundraising's figures for Reports (FR-34, part 4): gifts, Gift Aid, campaigns, sponsorship income and
// donors, as aggregates of Fundraising's own rows (sponsorship income from the ledger), never a name.
import { all, useSetting, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { rangeOf } from '#modules/finance'
import { ledgerIncome } from './grant-measures'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>
export const GIFT_KEYS: Breakdown[] = ['fundraising.fund', 'fundraising.campaign', 'fundraising.channel', 'production', 'month']
const NONE = 'none'

const COLUMN: Record<string, string> = {
  'fundraising.fund': 'd.fund_id',
  'fundraising.campaign': 'd.campaign_id',
  'fundraising.channel': 'd.channel',
  'production': 'd.production_id',
}
// not-policy: YYYY-MM of a date
const keyOf = (key: Breakdown, month: string) => key === 'month' ? `substr(${month}, 1, 7)` : COLUMN[key]!

/** A production or season scope narrows by the gift's production; any other scope is unsupported. */
function within(query: MeasureQuery, column: string): { sql: string, params: unknown[] } | null {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  if (!kind) return { sql: '', params: [] }
  if (kind === 'production') return { sql: ` AND ${column} = ?`, params: [id] }
  if (kind === 'season') return { sql: ` AND ${column} IN (SELECT id FROM core_productions WHERE season_id = ?)`, params: [id] }
  return null
}

interface Figure {
  /** The SQL value per group, over the table aliases in `from`. */
  value: string
  from: string
  where: string
  params: unknown[]
  /** The date column the period and month read. */
  day: string
  currency?: string
}

/** One row per group of the asked keys (and currency, for money) of the figure's rows dated in the period. */
async function figure(query: MeasureQuery, f: Figure): Answer {
  const scope = within(query, 'd.production_id')
  if (!scope) return 'unsupported'
  const groups = [...query.by.map((k, i) => `${keyOf(k, f.day)} AS g${i}`), ...(f.currency ? [`${f.currency} AS currency`] : [])]
  const by = [...query.by.map((_, i) => `g${i}`), ...(f.currency ? [f.currency] : [])]
  const rows = await all<Record<string, unknown>>(
    `SELECT ${[...groups, `${f.value} AS value`].join(', ')} FROM ${f.from}
      WHERE ${f.day} BETWEEN ? AND ? AND ${f.where}${scope.sql}
      ${by.length ? `GROUP BY ${by.join(', ')}` : ''}`, query.from, query.to, ...f.params, ...scope.params)
  return { rows: rows.map(r => rowOf(query, r, !!f.currency)) }
}

const rowOf = (query: MeasureQuery, r: Record<string, unknown>, money: boolean): MeasureRow => ({
  keys: Object.fromEntries(query.by.map((k, i) => [k, r[`g${i}`] === null ? NONE : String(r[`g${i}`])])),
  value: Number(r.value ?? 0),
  ...(money ? { currency: String(r.currency) } : {}),
})

const GIFTS = 'fundraising_donations d'
// K1: a gift refunded in part or in full still counts what it kept.
const RECEIVED = "d.state IN ('received', 'refunded')"

/** Gifts received in the period, a gift refunded in full no longer counted. */
export const donationsCount = (query: MeasureQuery) =>
  figure(query, { value: 'count(*)', from: GIFTS, where: "d.state = 'received'", params: [], day: 'd.received_on' })

/** What gifts received in the period came to, less what was refunded (K1). */
export const donationsTotal = (query: MeasureQuery) =>
  figure(query, { value: 'sum(d.amount_minor - d.refunded_minor)', from: GIFTS, where: RECEIVED, params: [], day: 'd.received_on', currency: 'd.currency' })

/** Distinct donors: an account, else the email given, else the gift itself (a gift with neither). */
export const donors = (query: MeasureQuery) =>
  figure(query, { value: 'count(DISTINCT coalesce(d.account_id, d.contact_email, d.id))', from: GIFTS, where: "d.state = 'received'", params: [], day: 'd.received_on' })

/** Gift Aid still to claim on eligible gifts received in the period, at today's rate (C4). */
export async function giftAidClaimable(query: MeasureQuery): Answer {
  const rate = Math.trunc(await useSetting('fundraising.gift-aid.rate-percent') as number)
  return figure(query, { value: `sum((d.amount_minor - d.refunded_minor) * ${rate} / 100)`, from: GIFTS, where: "d.state = 'received' AND d.gift_aid = 'eligible'", params: [], day: 'd.received_on', currency: 'd.currency' })
}

/** Gift Aid in claims recorded as submitted in the period, adjustments included, on the day submitted. */
export const giftAidClaimed = (query: MeasureQuery) =>
  figure(query, {
    value: 'sum(l.tax_minor)',
    from: 'fundraising_claim_lines l JOIN fundraising_claims c ON c.id = l.claim_id JOIN fundraising_donations d ON d.id = l.donation_id',
    where: "c.state IN ('submitted', 'paid')",
    params: [],
    day: 'c.submitted_on',
    currency: 'c.currency',
  })

/** Raised (K1) in the period by campaign: gifts less refunds, and money raised elsewhere on the day it opened. */
export async function campaignRaised(query: MeasureQuery): Answer {
  const rate = Math.trunc(await useSetting('fundraising.gift-aid.rate-percent') as number)
  const giftAid = `CASE WHEN d.gift_aid IN ('eligible', 'claimed', 'adjusted') AND (SELECT count_gift_aid FROM fundraising_campaigns WHERE id = d.campaign_id) = 1 THEN (d.amount_minor - d.refunded_minor) * ${rate} / 100 ELSE 0 END`
  const gifts = await figure(query, { value: `sum(d.amount_minor - d.refunded_minor + ${giftAid})`, from: GIFTS, where: `d.campaign_id IS NOT NULL AND ${RECEIVED}`, params: [], day: 'd.received_on', currency: 'd.currency' })
  if (gifts === 'unsupported') return gifts
  const { startsAt, endsAt } = await rangeOf(query.from, query.to)
  const offsets = await campaignRows(query, { value: 'sum(c.offset_minor)', where: 'c.offset_minor > 0 AND c.opens_at >= ? AND c.opens_at < ?', params: [startsAt, endsAt] })
  if (offsets === 'unsupported') return offsets
  return { rows: merged([...gifts.rows, ...offsets]) }
}

/** The targets of campaigns open at some time in the period, as they stand. */
export async function campaignTarget(query: MeasureQuery): Answer {
  const { startsAt, endsAt } = await rangeOf(query.from, query.to)
  const rows = await campaignRows(query, {
    value: 'sum(c.target_minor)',
    where: "c.target_minor IS NOT NULL AND c.state <> 'draft' AND c.opens_at < ? AND (c.closes_at IS NULL OR c.closes_at >= ?)",
    params: [endsAt, startsAt],
  })
  return rows === 'unsupported' ? rows : { rows }
}

async function campaignRows(query: MeasureQuery, f: { value: string, where: string, params: unknown[] }): Promise<MeasureRow[] | 'unsupported'> {
  const scope = within(query, 'c.production_id')
  if (!scope || query.by.some(k => k !== 'fundraising.campaign')) return 'unsupported'
  const byCampaign = query.by.length > 0
  const rows = await all<Record<string, unknown>>(
    `SELECT ${byCampaign ? 'c.id AS g0, ' : ''}c.currency, ${f.value} AS value FROM fundraising_campaigns c
      WHERE ${f.where}${scope.sql} GROUP BY ${byCampaign ? 'c.id, ' : ''}c.currency`, ...f.params, ...scope.params)
  return rows.map(r => rowOf(query, r, true))
}

/** Adds rows that share keys and currency. */
function merged(rows: MeasureRow[]): MeasureRow[] {
  const out = new Map<string, MeasureRow>()
  for (const row of rows) {
    const key = JSON.stringify([row.keys, row.currency])
    const at = out.get(key)
    if (at) at.value += row.value
    else out.set(key, { ...row, keys: { ...row.keys } })
  }
  return [...out.values()]
}

/** Sponsorship income credited in the period, from the ledger, for a production or all (S3). */
export const sponsorshipIncome = (query: MeasureQuery) => ledgerIncome(query, 'fundraising.sponsorship-income')
