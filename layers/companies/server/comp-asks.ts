// A company's complimentary tickets as its contacts see them (part 13, CT4, CT8, CT9, CO-49): what is on
// offer and left of the allowance, the asks made, and asking or cancelling through the issuing module.
import { z } from 'zod'
import { all, first, refuse, today, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { LIMITS } from '../shared/companies'
import type { CompTickets, MyCompTickets } from '../shared/views'
import { compIssuer, LIVE_ARRANGEMENT } from './comp-arrangements'
import { isLiveContact } from './contacts'

export const askInput = z.object({
  performanceId: z.string().min(1).max(64), // not-policy: shape bound
  quantity: z.number().int().min(1).max(LIMITS.places),
  name: z.string().trim().min(1).max(120), // not-policy: shape bound
  email: z.string().trim().email().max(254), // not-policy: the longest address there is
}).strict()

interface Live { companyId: string, name: string, publicName: string, places: number, needsApproval: number, endsOn: string | null, note: string | null, reasonTermId: string }

const LIVE = `SELECT c.id AS companyId, c.name, coalesce(c.public_name, c.name) AS publicName, a.places_per_production AS places, a.needs_approval AS needsApproval,
    a.ends_on AS endsOn, a.note, a.reason_term_id AS reasonTermId
  FROM companies_comp_arrangements a JOIN companies_companies c ON c.id = a.company_id WHERE c.archived_at IS NULL AND ${LIVE_ARRANGEMENT}`

const NOT_LIVE = { code: 'companies.comps.not-live', reason: 'This company has no complimentary tickets arrangement at the moment.', remedy: 'Ask the theatre if you think it should.' }

async function liveArrangement(companyId: string): Promise<Live | null> {
  return first<Live>(`${LIVE} AND a.company_id = ?`, await today(), companyId)
}

async function issuerOrRefuse() {
  return await compIssuer() ?? refuse('companies.comps.no-issuer', 'Complimentary tickets cannot be asked for at the moment.', { status: 409, remedy: 'Ask the theatre.' })
}

/** CT4: whether the account is a live contact of a company whose arrangement is live. */
export async function mayAsk(companyId: string, accountId: string): Promise<boolean> {
  return !!await liveArrangement(companyId) && isLiveContact(companyId, accountId)
}

/** The companies the account may ask for, by name, for My account; read before the date so a site with no time zone yet still opens. */
export async function myCompTickets(accountId: string): Promise<MyCompTickets[]> {
  const rows = await all<Live>(`SELECT c.id AS companyId, coalesce(c.public_name, c.name) AS publicName, a.places_per_production AS places, a.needs_approval AS needsApproval, a.ends_on AS endsOn
    FROM companies_comp_arrangements a JOIN companies_companies c ON c.id = a.company_id
    WHERE c.archived_at IS NULL AND a.ended_at IS NULL AND a.company_id IN (SELECT k.company_id FROM companies_contacts k WHERE k.ended_at IS NULL AND k.account_id IN (${accountScopeSql('?1')}))
    ORDER BY publicName`, accountId)
  if (!rows.length) return []
  const day = await today()
  return rows.filter(r => r.endsOn === null || r.endsOn >= day)
    .map(r => ({ companyId: r.companyId, company: r.publicName, places: r.places, needsApproval: !!r.needsApproval, endsOn: r.endsOn }))
}

/** CT8, CT9: the productions on offer with what is left of the allowance on each, and the company's asks. */
export async function compTicketsOf(companyId: string): Promise<CompTickets> {
  const live = await liveArrangement(companyId) ?? refuse(NOT_LIVE.code, NOT_LIVE.reason, { status: 404, remedy: NOT_LIVE.remedy })
  const issuer = await compIssuer()
  const [offers, asks] = issuer ? await Promise.all([issuer.offers(companyId), issuer.list(companyId)]) : [[], []]
  return {
    company: live.publicName,
    places: live.places,
    needsApproval: !!live.needsApproval,
    endsOn: live.endsOn,
    note: live.note,
    issuer: !!issuer,
    offers: offers.map(o => ({ ...o, left: Math.max(0, live.places - o.used) })),
    asks,
  }
}

/** CT5 to CT7: asks for tickets with the arrangement's reason and allowance; issued at once or left waiting. */
export async function askForCompany(unit: UnitView, companyId: string, input: z.infer<typeof askInput>): Promise<{ requestId: string, issued: boolean }> {
  const live = await liveArrangement(companyId) ?? refuse(NOT_LIVE.code, NOT_LIVE.reason, { status: 409, remedy: NOT_LIVE.remedy })
  return (await issuerOrRefuse()).request(unit, {
    companyRef: companyId,
    companyName: live.name,
    performanceId: input.performanceId,
    quantity: input.quantity,
    email: input.email,
    name: input.name,
    reasonTermId: live.reasonTermId,
    allowance: live.places,
    needsApproval: !!live.needsApproval,
  })
}

/** CT9: any contact may withdraw the company's waiting ask or cancel its tickets before the start. */
export async function cancelForCompany(unit: UnitView, actor: Actor, companyId: string, requestId: string): Promise<void> {
  await (await issuerOrRefuse()).cancel(unit, { companyRef: companyId, requestId, by: actor.accountId ?? null })
}
