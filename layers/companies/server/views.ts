// What the console's Companies list and a company's record page show (spec part 5): read only.
import { all, can, first, refuse, usePoint } from '#kit'
import type { Actor } from '#kit'
import { addressesFor } from '#modules/core'
import type { EngagementKind, Receives } from '../shared/companies'
import { waitingByEngagement } from './waiting'
import type { NoteEngagement, NoteLine, SettlementNote } from './points/settlement-note'
import type { AllocationRow, CompanyDetail, CompanyRow, ContactRow, EngagementDetail, EngagementListRow, EngagementRow, GuestRow } from '../shared/views'

const LAST_DATE = '(SELECT max(p.starts_at) FROM core_performances p WHERE p.production_id = e.production_id)'
export const PERSON = 'CASE WHEN a.anonymised_at IS NOT NULL THEN \'Former member\' ELSE coalesce(nullif(a.name, \'\'), \'Unnamed person\') END'

/** Every company, archived ones last, with what the list shows of each. */
export async function listCompanies(): Promise<CompanyRow[]> {
  const rows = await all<Omit<CompanyRow, 'archived' | 'kinds'> & { archivedAt: number | null, kinds: string | null }>(`
    SELECT c.id, c.name, c.public_name AS publicName, c.archived_at AS archivedAt,
      (SELECT count(*) FROM companies_engagements e WHERE e.company_id = c.id AND e.state NOT IN ('cancelled', 'settled')) AS live,
      (SELECT group_concat(DISTINCT e.kind) FROM companies_engagements e WHERE e.company_id = c.id) AS kinds,
      (SELECT ${PERSON} FROM companies_contacts k JOIN core_accounts a ON a.id = k.account_id WHERE k.company_id = c.id AND k.ended_at IS NULL AND k.is_primary = 1) AS primaryContact,
      (SELECT max(${LAST_DATE}) FROM companies_engagements e WHERE e.company_id = c.id AND e.state <> 'cancelled') AS lastDate
    FROM companies_companies c WHERE c.merged_into_id IS NULL ORDER BY c.archived_at IS NOT NULL, c.name COLLATE NOCASE`)
  return rows.map(({ archivedAt, kinds, ...r }) => ({ ...r, archived: archivedAt !== null, kinds: (kinds?.split(',') ?? []) as EngagementKind[] }))
}

/** One company for its record page, with what the viewer may do. Contacts' addresses and phones only for someone who manages contacts. */
export async function companyDetail(actor: Actor, id: string): Promise<CompanyDetail> {
  const company = await first<Omit<CompanyDetail, 'archived' | 'individual' | 'canManage' | 'canMerge' | 'canOpenEngagement' | 'canManageContacts' | 'contacts' | 'engagements'> & { archivedAt: number | null, individual: number }>(`
    SELECT id, name, public_name AS publicName, legal_name AS legalName, registration, tax_number AS taxNumber, address, postcode,
      invoice_email AS invoiceEmail, website, description, notes, individual, archived_at AS archivedAt, created_at AS createdAt
    FROM companies_companies WHERE id = ? AND merged_into_id IS NULL`, id)
  if (!company) refuse('core.not-found', 'There is no such company.', { status: 404 })
  const [canManage, canMerge, canOpenEngagement, manage, contacts, engagements] = await Promise.all([
    can(actor, 'companies.company.manage', ['companies.company', id]).then(d => d.allowed),
    can(actor, 'companies.company.merge', ['companies.company', id]).then(d => !!d.allowed),
    can(actor, 'companies.engagement.manage', ['companies.company', id]).then(d => d.allowed),
    can(actor, 'companies.contact.manage', ['companies.company', id]).then(d => d.allowed),
    contactsOf(id),
    all<EngagementRow>(`SELECT e.id, e.title, e.kind, e.state, e.production_id AS productionId, ${LAST_DATE} AS lastDate
      FROM companies_engagements e WHERE e.company_id = ? ORDER BY e.created_at DESC`, id),
  ])
  const emails = manage ? await addressesFor(contacts.map(c => c.accountId), 'audience') : new Map<string, string | null>()
  const { archivedAt, individual, ...rest } = company!
  return {
    ...rest,
    archived: archivedAt !== null,
    individual: !!individual,
    canManage,
    canMerge,
    canOpenEngagement,
    canManageContacts: manage,
    contacts: contacts.map(c => ({ ...c, email: emails.get(c.accountId) ?? null, dayPhone: manage ? c.dayPhone : null })),
    engagements,
  }
}

async function contactsOf(companyId: string): Promise<ContactRow[]> {
  const rows = await all<Omit<ContactRow, 'receives' | 'email' | 'unclaimed' | 'isPrimary'> & { receives: string, isPrimary: number, claimedAt: number | null }>(`
    SELECT k.id, k.account_id AS accountId, ${PERSON} AS name, k.role, k.is_primary AS isPrimary, k.receives, k.day_phone AS dayPhone, a.first_signed_in_at AS claimedAt
    FROM companies_contacts k JOIN core_accounts a ON a.id = k.account_id
    WHERE k.company_id = ? AND k.ended_at IS NULL ORDER BY k.is_primary DESC, name COLLATE NOCASE`, companyId)
  return rows.map(({ receives, isPrimary, claimedAt, ...r }) => ({ ...r, isPrimary: !!isPrimary, receives: JSON.parse(receives) as Receives[], email: null, unclaimed: claimedAt === null }))
}

/** The Engagements list: every engagement with its company, production and dates, newest first. */
export async function listEngagements(): Promise<EngagementListRow[]> {
  const waiting = await waitingByEngagement()
  const rows = await all<Omit<EngagementListRow, 'waiting'>>(`SELECT e.id, e.title, e.kind, e.state, e.production_id AS productionId, c.id AS companyId, c.name AS company,
      (SELECT min(p.starts_at) FROM core_performances p WHERE p.production_id = e.production_id) AS firstDate, ${LAST_DATE} AS lastDate
    FROM companies_engagements e JOIN companies_companies c ON c.id = e.company_id ORDER BY e.created_at DESC`)
  return rows.map(r => ({ ...r, waiting: waiting.get(r.id) ?? null }))
}

/** One engagement for its staff page: the outline, the production, and its history newest first. */
/** What the modules funding a company note against an engagement (BC-41), in contribution order. */
export async function settlementNotes(engagement: NoteEngagement): Promise<NoteLine[]> {
  const found = await usePoint<SettlementNote>('companies.settlement-note')
  return (await Promise.all(found.map(c => c.value.lines(engagement)))).flat()
}

export async function engagementDetail(actor: Actor, id: string): Promise<EngagementDetail> {
  const engagement = await first<Omit<EngagementDetail, 'history' | 'canManage'>>(`SELECT e.id, e.title, e.kind, e.state, e.cancel_reason AS cancelReason, e.currency,
      e.production_id AS productionId, p.title AS production, e.season_id AS seasonId, c.id AS companyId, c.name AS company, e.created_at AS createdAt,
      (SELECT min(pf.starts_at) FROM core_performances pf WHERE pf.production_id = e.production_id) AS firstDate,
      (SELECT max(pf.starts_at) FROM core_performances pf WHERE pf.production_id = e.production_id) AS lastDate
    FROM companies_engagements e JOIN companies_companies c ON c.id = e.company_id LEFT JOIN core_productions p ON p.id = e.production_id WHERE e.id = ?`, id)
  if (!engagement) refuse('core.not-found', 'There is no such engagement.', { status: 404 })
  const [canManage, history] = await Promise.all([
    can(actor, 'companies.engagement.manage', ['companies.engagement', id]).then(d => d.allowed),
    all<EngagementDetail['history'][number]>(`SELECT v.id, v.kind, v.from_state AS fromState, v.to_state AS toState, v.at,
        CASE WHEN v.actor_id IS NULL THEN NULL ELSE (SELECT ${PERSON} FROM core_accounts a WHERE a.id = v.actor_id) END AS actor
      FROM companies_engagement_events v WHERE v.engagement_id = ? ORDER BY v.at DESC, v.id DESC`, id),
  ])
  return { ...engagement!, canManage, history }
}

/** A company's live contacts by name, for picking who answered on paper. */
export async function liveContactNames(companyId: string): Promise<{ accountId: string, name: string }[]> {
  return all(`SELECT k.account_id AS accountId, ${PERSON} AS name FROM companies_contacts k JOIN core_accounts a ON a.id = k.account_id
    WHERE k.company_id = ? AND k.ended_at IS NULL ORDER BY k.is_primary DESC, name COLLATE NOCASE`, companyId)
}

/** An engagement's guest places by performance, soonest first, with the guests named on each (L1 to L4). */
export async function guestPlaces(engagementId: string): Promise<AllocationRow[]> {
  const [allocations, guests] = await Promise.all([
    all<Omit<AllocationRow, 'guests'>>(`SELECT a.id, a.performance_id AS performanceId, p.starts_at AS startsAt, a.places, a.named, a.state, a.names_due_at AS namesDueAt
      FROM companies_allocations a JOIN core_performances p ON p.id = a.performance_id WHERE a.engagement_id = ? ORDER BY p.starts_at, a.id`, engagementId),
    all<GuestRow & { allocationId: string }>(`SELECT g.id, g.allocation_id AS allocationId, ${PERSON} AS name, g.places, g.state
      FROM companies_guests g JOIN companies_allocations al ON al.id = g.allocation_id JOIN core_accounts a ON a.id = g.account_id
      WHERE al.engagement_id = ? AND g.state <> 'withdrawn' ORDER BY g.created_at, g.id`, engagementId),
  ])
  return allocations.map(a => ({ ...a, guests: guests.filter(g => g.allocationId === a.id).map(({ allocationId: _, ...g }) => g) }))
}
