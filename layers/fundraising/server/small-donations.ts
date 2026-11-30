// The Small Donations Scheme top-up inside a Gift Aid claim (FR-46, SD4 to SD6, M8): one tax year that
// the claim also carries Gift Aid for, within the annual cap (and as much again for each community
// building, from gifts collected in it) and ten times that year's Gift Aid gifts.
import { all, first, nowMs, refuse, today, useSetting, type UnitView } from '#kit'
import { listSpaces } from '#modules/core'
import { postEntries } from '#modules/finance'
import { apportion } from './claim-lines'
import { MATCHING, smallDeadline, taxYearOf, topUp, yearOfLabel, type TaxYear } from './small-donation-years'

export interface BuildingGifts { spaceId: string, eligibleMinor: number }
export interface SmallFigures { taxYear: string | null, eligibleMinor: number, buildings: BuildingGifts[], capMinor: number, matchingMinor: number, earlierMinor: number, deductedMinor: number, totalMinor: number, topupMinor: number }

const NONE: SmallFigures = { taxYear: null, eligibleMinor: 0, buildings: [], capMinor: 0, matchingMinor: 0, earlierMinor: 0, deductedMinor: 0, totalMinor: 0, topupMinor: 0 }

const SMALL = "FROM fundraising_donations WHERE state = 'received' AND sds_status = 'eligible' AND received_on BETWEEN ?1 AND ?2"
const DONE = "SELECT id FROM fundraising_claims WHERE state IN ('submitted', 'paid') AND id <> ?"

async function earliestYear(upTo: string, giftAid: readonly { receivedOn: string }[]): Promise<TaxYear | null> {
  const carried = new Set(giftAid.map(g => taxYearOf(g.receivedOn).label))
  const days = await all<{ day: string }>(`SELECT DISTINCT received_on AS day ${SMALL.replace('BETWEEN ?1 AND ?2', '<= ?1')} ORDER BY received_on`, upTo)
  const now = await today()
  for (const { day } of days) {
    const year = taxYearOf(day)
    if (carried.has(year.label) && now <= smallDeadline(day)) return year
  }
  return null
}

/** The community buildings by name, for a collection's picker and a claim's panel. */
export async function buildingChoices(): Promise<{ id: string, name: string }[]> {
  const ids = await useSetting('fundraising.small-donations.community-buildings') as string[]
  if (!ids.length) return []
  return (await listSpaces({ archived: true })).filter(s => ids.includes(s.id)).map(s => ({ id: s.id, name: s.name }))
}

/** The year's small gifts collected in each community building (SD5), by the collection's space. */
async function buildingsOf(spaces: readonly string[], start: string, until: string): Promise<BuildingGifts[]> {
  if (!spaces.length) return []
  return all<BuildingGifts>(
    `SELECT c.space_id AS spaceId, sum(d.amount_minor - d.refunded_minor) AS eligibleMinor FROM fundraising_donations d JOIN fundraising_collections c ON c.donation_id = d.id
      WHERE d.state = 'received' AND d.sds_status = 'eligible' AND d.received_on BETWEEN ?1 AND ?2 AND c.space_id IN (SELECT value FROM json_each(?3))
      GROUP BY c.space_id ORDER BY c.space_id`, start, until, JSON.stringify(spaces))
}

/** The claim's small donations, given the Gift Aid gifts it carries. */
export async function smallDonationsFor(claimId: string, upTo: string, giftAid: readonly { receivedOn: string, amountMinor: number }[], ratePercent: number): Promise<SmallFigures> {
  if (!await useSetting('fundraising.small-donations.enabled')) return NONE
  const year = await earliestYear(upTo, giftAid)
  if (!year) return NONE
  const until = upTo < year.end ? upTo : year.end
  const inYear = (day: string) => day >= year.start && day <= year.end
  const eligible = await first<{ n: number | null }>(`SELECT sum(amount_minor - refunded_minor) AS n ${SMALL}`, year.start, until)
  const earlierGiftAid = await first<{ n: number | null }>(
    `SELECT sum(l.amount_minor) AS n FROM fundraising_claim_lines l JOIN fundraising_donations d ON d.id = l.donation_id
      WHERE l.kind = 'claim' AND l.claim_id IN (${DONE}) AND d.received_on BETWEEN ? AND ?`, claimId, year.start, year.end)
  const earlier = await first<{ total: number | null, deducted: number | null }>(
    `SELECT sum(CASE WHEN sds_tax_year = ? THEN sds_total_minor END) AS total, sum(sds_deducted_minor) AS deducted FROM fundraising_claims WHERE id IN (${DONE})`, year.label, claimId)
  const refunded = await first<{ n: number | null }>("SELECT sum(refunded_minor) AS n FROM fundraising_donations WHERE sds_status = 'claimed'")
  const spaces = await useSetting('fundraising.small-donations.community-buildings') as string[]
  const buildings = await buildingsOf(spaces, year.start, until)
  const inBuilding = (id: string) => buildings.find(b => b.spaceId === id)?.eligibleMinor ?? 0
  const giftAidMinor = giftAid.filter(g => inYear(g.receivedOn)).reduce((s, g) => s + g.amountMinor, 0) + (earlierGiftAid?.n ?? 0)
  const figures = {
    eligibleMinor: eligible?.n ?? 0,
    buildings,
    capMinor: await useSetting('fundraising.small-donations.annual-cap') as number,
    matchingMinor: giftAidMinor * MATCHING,
    earlierMinor: earlier?.total ?? 0,
  }
  const poolsMinor = [figures.eligibleMinor - buildings.reduce((s, b) => s + b.eligibleMinor, 0), ...spaces.map(inBuilding)]
  return { taxYear: year.label, ...figures, ...topUp({ ...figures, poolsMinor, owedBackMinor: (refunded?.n ?? 0) - (earlier?.deducted ?? 0), ratePercent }) }
}

export const FIGURE_COLUMNS = ['sds_tax_year', 'sds_eligible_minor', 'sds_buildings', 'sds_cap_minor', 'sds_matching_minor', 'sds_earlier_minor', 'sds_deducted_minor', 'sds_total_minor', 'sds_topup_minor'] as const
export const figureValues = (f: SmallFigures) => [f.taxYear, f.eligibleMinor, JSON.stringify(f.buildings), f.capMinor, f.matchingMinor, f.earlierMinor, f.deductedMinor, f.totalMinor, f.topupMinor]

const STALE = { code: 'fundraising.claim.stale', reason: 'Some gifts have changed since the claim was gathered.', remedy: 'Refresh the claim, then check it again.' }

/** Refuses a claim whose stored small donations no longer match the gifts. */
export function refuseIfChanged(stored: SmallFigures, now: SmallFigures): void {
  if (figureValues(stored).some((v, i) => v !== figureValues(now)[i])) refuse(STALE.code, STALE.reason, { status: 409, remedy: STALE.remedy }) // not-policy: HTTP status
}

const RECEIVABLE = { key: 'fundraising.gift-aid-receivable' }

/** M8 and SD4 on submission: the year's small gifts up to the claim's day are claimed, and each fund is owed its share. */
export async function submitSmallDonations(unit: UnitView, claim: { id: string, upTo: string, currency: string }, f: SmallFigures): Promise<void> {
  if (!f.taxYear) return
  const year = yearOfLabel(f.taxYear)
  const until = claim.upTo < year.end ? claim.upTo : year.end
  const funds = await all<{ fundId: string, n: number, amountMinor: number }>(`SELECT fund_id AS fundId, count(*) AS n, sum(amount_minor - refunded_minor) AS amountMinor ${SMALL} GROUP BY fund_id ORDER BY fund_id`, year.start, until)
  unit.add({ sql: `UPDATE fundraising_donations SET sds_status = 'claimed', updated_at = ?3 WHERE id IN (SELECT id ${SMALL})`, params: [year.start, until, nowMs()] })
    .expect(funds.reduce((s, x) => s + x.n, 0), STALE)
  if (!f.topupMinor) return
  const shares = apportion(f.topupMinor, funds.map(x => ({ key: x.fundId, weight: x.amountMinor })))
  const entries = [...shares.map(s => ({ account: { key: 'fundraising.small-donations', scope: s.key }, amountMinor: -s.amountMinor })), { account: RECEIVABLE, amountMinor: f.topupMinor }]
  await postEntries(unit, { key: `fundraising:claim:${claim.id}:small-donations`, source: { module: 'fundraising', type: 'claim', id: claim.id }, kind: 'recognition', entries })
}
