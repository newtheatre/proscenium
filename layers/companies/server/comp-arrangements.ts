// Complimentary tickets arrangements (part 13, rules CT1 to CT4 and CT10): one per company, giving its
// live contacts an allowance per production until an end date.
import { z } from 'zod'
import { all, can, first, newId, nowMs, refuse, runInContext, today, useContext, usePoint, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { getTerm } from '#modules/core'
import { LIMITS } from '../shared/companies'
import type { CompArrangementView } from '../shared/views'
import type { Company } from './companies'
import type { CompIssuer } from './points/comp-issuer'

const REASONS = 'box-office.comp-reason'
const SECOND = 1000 // not-policy: durations are stored in seconds
const DAY = 86_400_000 // not-policy: a day in milliseconds

/** CT1, as SQL on an arrangement aliased `a`, with today bound as `?`. */
export const LIVE_ARRANGEMENT = 'a.ended_at IS NULL AND (a.ends_on IS NULL OR a.ends_on >= ?)'

export const arrangementInput = z.object({
  reasonTermId: z.string().min(1),
  places: z.number().int().min(0).max(LIMITS.places),
  needsApproval: z.boolean(),
  endsOn: z.iso.date().nullable(),
  note: z.string().trim().max(LIMITS.description).transform(v => v || null).nullable().optional(),
})

interface Row { reasonTermId: string, places: number, needsApproval: number, endsOn: string | null, note: string | null, endedAt: number | null }

/** CT3: the day after `today` (YYYY-MM-DD) on which the theatre's year next ends, or null while it has none. */
export function nextYearEndOn(day: string, yearEnd: string | null): string | null {
  if (!yearEnd) return null
  const thisYear = `${day.slice(0, 4)}-${yearEnd}`
  return thisYear >= day ? thisYear : `${Number(day.slice(0, 4)) + 1}-${yearEnd}`
}

/** The company's arrangement for its record tab, with the defaults a new one starts from. */
export async function arrangementOf(actor: Actor, companyId: string): Promise<CompArrangementView> {
  const [row, canManage, day, places, yearEnd] = await Promise.all([
    first<Row>(`SELECT reason_term_id AS reasonTermId, places_per_production AS places, needs_approval AS needsApproval, ends_on AS endsOn, note, ended_at AS endedAt
      FROM companies_comp_arrangements WHERE company_id = ?`, companyId),
    can(actor, 'companies.comps.manage', ['companies.company', companyId]).then(d => d.allowed),
    today(),
    useSetting('companies.comps.default-places') as Promise<number>,
    useSetting('core.organisation.year-end') as Promise<string | null>,
  ])
  const defaults = { places, endsOn: nextYearEndOn(day, yearEnd) }
  const issuer = await compIssuer()
  const asks = row && issuer ? await issuer.list(companyId) : []
  if (!row) return { arrangement: null, canManage, defaults, issuer: !!issuer, asks }
  const reason = (await getTerm(row.reasonTermId))?.label ?? null
  const live = row.endedAt === null && (row.endsOn === null || row.endsOn >= day)
  return { arrangement: { ...row, needsApproval: !!row.needsApproval, reason, live }, canManage, defaults, issuer: !!issuer, asks }
}

/** The module that issues complimentary tickets (Box office), run as itself; null while none is on. */
export async function compIssuer(): Promise<CompIssuer | null> {
  const [found] = await usePoint<CompIssuer>('companies.comp-issuer')
  if (!found) return null
  const as = <T>(run: () => Promise<T>) => runInContext({ ...useContext(), module: found.module }, run)
  return {
    offers: companyRef => as(() => found.value.offers(companyRef)),
    request: (unit, request) => as(() => found.value.request(unit, request)),
    cancel: (unit, request) => as(() => found.value.cancel(unit, request)),
    list: companyRef => as(() => found.value.list(companyRef)),
  }
}

/** CT2, CT3: sets up or changes the arrangement; a later set-up of an ended one keeps its row. */
export async function setArrangement(unit: UnitView, actor: Actor, company: Company, input: z.infer<typeof arrangementInput>): Promise<void> {
  if (company.archivedAt !== null) refuse('companies.company.archived', 'This company is archived.', { status: 409, remedy: 'Restore it first.' })
  if (input.endsOn !== null && input.endsOn < await today())
    refuse('companies.comps.past-end', 'That end date has already passed.', { status: 422, fields: { endsOn: 'invalid' }, remedy: 'Choose today or a later date, or leave it blank.' })
  const term = await getTerm(input.reasonTermId)
  if (!term || term.vocabularyKey !== REASONS || term.retired)
    refuse('companies.comps.bad-reason', 'That reason is not on the list of reasons for complimentary tickets.', { status: 422, fields: { reasonTermId: 'invalid' }, remedy: 'Choose a reason from the list.' })
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO companies_comp_arrangements (id, company_id, reason_term_id, places_per_production, needs_approval, ends_on, note, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (company_id) DO UPDATE SET reason_term_id = excluded.reason_term_id, places_per_production = excluded.places_per_production,
        needs_approval = excluded.needs_approval, ends_on = excluded.ends_on, note = excluded.note, ended_at = NULL, updated_at = excluded.updated_at`,
    params: [newId('cpt'), company.id, term!.id, input.places, input.needsApproval ? 1 : 0, input.endsOn, input.note ?? null, actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'update', record: ['companies.company', company.id], detail: { comps: 'set', places: input.places, needsApproval: input.needsApproval } })
}

/** Ends the arrangement now; tickets already issued stand (CT10). */
export function endArrangement(unit: UnitView, companyId: string): void {
  const at = nowMs()
  unit.add({ sql: 'UPDATE companies_comp_arrangements SET ended_at = ?, updated_at = ? WHERE company_id = ? AND ended_at IS NULL', params: [at, at, companyId] })
    .expect(1, { code: 'companies.comps.not-live', reason: 'This company has no complimentary tickets arrangement to end.', remedy: 'Refresh the page.' })
  unit.audit({ action: 'update', record: ['companies.company', companyId], detail: { comps: 'ended' } })
}

/** CT10: live arrangements with an end date within `companies.comps.remind-before`, soonest first. */
export async function arrangementsEnding(): Promise<{ companyId: string, name: string, endsOn: string }[]> {
  const ahead = (await useSetting('companies.comps.remind-before') as number) * SECOND
  const day = await today()
  const until = new Date(Date.parse(`${day}T00:00:00Z`) + ahead + DAY).toISOString().slice(0, 10) // not-policy: the length of a date
  return all(`SELECT c.id AS companyId, c.name, a.ends_on AS endsOn FROM companies_comp_arrangements a JOIN companies_companies c ON c.id = a.company_id
    WHERE ${LIVE_ARRANGEMENT} AND a.ends_on IS NOT NULL AND a.ends_on < ? AND c.archived_at IS NULL ORDER BY a.ends_on, c.name`, day, until)
}
