// Donations in the console (FR-17, screens C2 and C3): newest first, searched by reference or donor,
// filtered by fund, campaign, state, how given, Gift Aid and when. Reading them is audited by the ability.
import { and, count, sql } from 'drizzle-orm'
import { all, first, refuse, useDb, type ListRead } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { donations } from './db/schema'

export interface DonationLine { id: string, reference: string | null, donor: string | null, amountMinor: number, refundedMinor: number, currency: string, fund: string, channel: string, state: string, receivedOn: string | null, giftAid: string }
export interface Donation extends DonationLine {
  fundId: string
  campaignId: string | null
  campaign: string | null
  accountId: string | null
  email: string | null
  acknowledgeAs: string | null
  message: string | null
  intentId: string | null
  giftAidReason: string | null
  howReceived: string | null
  createdAt: number
}

const DONOR = 'coalesce(d.donor_name, d.organisation_name, a.name, d.contact_email)'
const LINE = `d.id, d.reference, ${DONOR} AS donor, d.amount_minor AS amountMinor, d.refunded_minor AS refundedMinor, d.currency,
  f.name AS fund, d.channel, d.state, d.received_on AS receivedOn, d.gift_aid AS giftAid`
const FROM = 'FROM fundraising_donations d JOIN fundraising_funds f ON f.id = d.fund_id LEFT JOIN core_accounts a ON a.id = d.account_id'
const PAGE = 200 // not-policy: one screen of a list, searched for the rest

const d = donations
const DONOR_OF = sql<string | null>`coalesce(${d.donorName}, ${d.organisationName}, (SELECT a.name FROM core_accounts a WHERE a.id = ${d.accountId}), ${d.contactEmail})`

/** C2: one page of the list, every search word found in the reference or the donor. */
export async function listDonations(read: ListRead, words: string[]): Promise<{ rows: DonationLine[], total: number }> {
  const found = words.map(w => sql`(instr(lower(coalesce(${d.reference}, '')), ${w}) > 0 OR instr(lower(coalesce(${DONOR_OF}, '')), ${w}) > 0)`)
  const where = and(read.where(), ...found)
  const db = useDb()
  const rows = await db.select({
    id: d.id, reference: d.reference, donor: DONOR_OF, amountMinor: d.amountMinor, refundedMinor: d.refundedMinor, currency: d.currency,
    fund: sql<string>`(SELECT f.name FROM fundraising_funds f WHERE f.id = ${d.fundId})`, channel: d.channel, state: d.state, receivedOn: d.receivedOn, giftAid: d.giftAid,
  }).from(d).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(d).where(where) as [{ n: number }]
  return { rows: rows as DonationLine[], total }
}

/** The command palette: received or refunded gifts whose reference or donor holds the words typed. */
export async function findDonations(q: string, most: number): Promise<string[]> {
  const like = `%${q.toLowerCase()}%`
  return (await all<{ id: string }>(`SELECT d.id ${FROM} WHERE d.state IN ('received', 'refunded') AND (lower(coalesce(d.reference, '')) LIKE ?1 OR lower(coalesce(${DONOR}, '')) LIKE ?1)
    ORDER BY coalesce(d.received_on, '') DESC, d.created_at DESC LIMIT ?2`, like, most)).map(r => r.id)
}

/** A person's gifts received or refunded, merged accounts included, for the Giving tab on their account. */
export async function donationsOf(accountId: string): Promise<DonationLine[]> {
  return all<DonationLine>(`SELECT ${LINE} ${FROM} WHERE d.state IN ('received', 'refunded') AND d.account_id IN (${accountScopeSql('?1')})
    ORDER BY coalesce(d.received_on, '') DESC, d.created_at DESC LIMIT ${PAGE}`, accountId)
}

export async function getDonation(id: string): Promise<Donation> {
  const row = await first<Donation>(
    `SELECT ${LINE}, d.fund_id AS fundId, d.campaign_id AS campaignId, (SELECT title FROM fundraising_campaigns WHERE id = d.campaign_id) AS campaign, d.account_id AS accountId, d.contact_email AS email, d.acknowledge_as AS acknowledgeAs,
       d.message, d.intent_id AS intentId, d.gift_aid_reason AS giftAidReason, d.how_received AS howReceived, d.created_at AS createdAt ${FROM} WHERE d.id = ?`, id)
  return row ?? refuse('core.not-found', 'There is no gift with that reference.', { status: 404 })
}
