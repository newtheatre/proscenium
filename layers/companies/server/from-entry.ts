// CO-13, rule E2: an entry accepted on the programme board opens a confirmed engagement for its new
// production, with its company (the one the proposal named, the applicant's own, or one found or made by name). The applicant
// becomes a contact only of a company made for them or one with no contacts yet (week review ruling 6).
import { all, first, isEnabled, newId, nowMs, useContext, usePoint, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { setProductionCompanyName } from '#modules/core'
import { createCompany, type Company } from './companies'
import type { EntryCompany } from './points/entry-company'
import { addContact, isLiveContact, liveContacts } from './contacts'
import { LIMITS, RECEIVES } from '../shared/companies'

export interface AcceptedEntry { entryId: string, seasonId: string, productionId: string, applicantAccountId: string | null, companyId: string | null }

const sourceRef = (entryId: string) => `programme-planning:entry:${entryId}`

/** A festival's season makes acts (FS); without Festival switched on every season is a visiting one. */
async function kindFor(seasonId: string): Promise<'act' | 'visiting'> {
  if (!(await isEnabled('festival'))) return 'visiting'
  return await first('SELECT 1 FROM festival_festivals WHERE season_id = ? AND archived_at IS NULL', seasonId) ? 'act' : 'visiting'
}

/** The one unarchived company the applicant is a live contact of, so a returning society is not made again under a person's name. */
async function ownCompany(accountId: string): Promise<Company | null> {
  const rows = await all<Company>(`SELECT DISTINCT c.id, c.name, c.public_name AS publicName, c.archived_at AS archivedAt FROM companies_companies c
    JOIN companies_contacts k ON k.company_id = c.id WHERE k.account_id IN (${accountScopeSql('?1')}) AND k.ended_at IS NULL AND c.archived_at IS NULL LIMIT 2`, accountId)
  return rows.length === 1 ? rows[0]! : null
}

/** CO-51: the company the entry's proposal named, from the first contributor that knows one. */
async function namedOnProposal(entryId: string): Promise<string | null> {
  for (const c of await usePoint<EntryCompany>('companies.entry-company')) {
    const name = await c.value.companyNameFor(entryId).catch(() => null)
    if (name) return name
  }
  return null
}

/** One found by name (case ignored), or made with it. */
async function foundOrMade(unit: UnitView, name: string): Promise<{ company: Company, made: boolean }> {
  const found = await first<Company>('SELECT id, name, public_name AS publicName, archived_at AS archivedAt FROM companies_companies WHERE lower(name) = lower(?) AND archived_at IS NULL', name)
  if (found) return { company: found, made: false }
  const id = await createCompany(unit, useContext().actor, { name })
  return { company: { id, name, publicName: null, archivedAt: null }, made: true }
}

/**
 * The entry's company if it is live; else the company the proposal named (CO-51), found by name or made; else the
 * applicant's own company; else one found by the applicant's name or made with it.
 */
async function companyFor(unit: UnitView, entry: AcceptedEntry): Promise<{ company: Company, made: boolean, typed?: boolean } | null> {
  const named = entry.companyId ? await first<Company>('SELECT id, name, public_name AS publicName, archived_at AS archivedAt FROM companies_companies WHERE id = ? AND archived_at IS NULL', entry.companyId) : null
  if (named) return { company: named, made: false }
  const asked = (await namedOnProposal(entry.entryId))?.trim().slice(0, LIMITS.name)
  if (asked) return { ...await foundOrMade(unit, asked), typed: true }
  const own = entry.applicantAccountId ? await ownCompany(entry.applicantAccountId) : null
  if (own) return { company: own, made: false }
  const applicant = entry.applicantAccountId ? await first<{ name: string | null }>('SELECT name FROM core_accounts WHERE id = ? AND anonymised_at IS NULL', entry.applicantAccountId) : null
  return applicant?.name ? foundOrMade(unit, applicant.name) : null
}

/** Opens the engagement once per entry: a second delivery finds it by its source and changes nothing. */
export async function openFromEntry(unit: UnitView, entry: AcceptedEntry): Promise<string | null> {
  if (await first('SELECT 1 FROM companies_engagements WHERE source_ref = ?', sourceRef(entry.entryId))) return null
  const production = await first<{ title: string }>('SELECT title FROM core_productions WHERE id = ?', entry.productionId)
  const found = production && await companyFor(unit, entry)
  if (!found) return null
  const { company, made, typed } = found
  const actor = useContext().actor
  const id = newId('cpe')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO companies_engagements (id, company_id, kind, production_id, season_id, title, state, currency, source_ref, created_by, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, NULL, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM companies_engagements WHERE source_ref = ? OR (production_id = ? AND state <> 'cancelled'))`,
    params: [id, company.id, await kindFor(entry.seasonId), entry.productionId, entry.seasonId, production.title, await useSetting('core.locale.currency') as string, sourceRef(entry.entryId), at, at, sourceRef(entry.entryId), entry.productionId],
  }).expect(1, { code: 'companies.engagement.production-taken', reason: 'This production already has an engagement.', remedy: 'Open that engagement instead.' })
  unit.add({
    sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, from_state, to_state, actor_id, at, created_at) VALUES (?, ?, \'opened\', NULL, \'confirmed\', NULL, ?, ?)',
    params: [newId('cpev'), id, at, at],
  })
  await setProductionCompanyName(unit, entry.productionId, company.publicName ?? company.name)
  // Anyone may type a company's name on an application, so a company that already has contacts is linked but not
  // joined: its own contacts or staff add the applicant if they should be one (week review ruling 6).
  if (entry.applicantAccountId && (made || (!(await liveContacts(company.id)).length && !(await isLiveContact(company.id, entry.applicantAccountId)))))
    await addContact(unit, actor, company, { accountId: entry.applicantAccountId, primary: typed && !made ? undefined : true, receives: [...RECEIVES], known: { accountId: entry.applicantAccountId } })
  unit.audit({ action: 'create', record: ['companies.engagement', id], detail: { companyId: company.id, entryId: entry.entryId, made } })
  unit.announce('companies.engagement.changed', { engagementId: id, from: null, to: 'confirmed' }, { record: ['companies.engagement', id] })
  return id
}
