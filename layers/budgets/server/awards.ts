// Funding awards (BC-38, spec part 3, "The award"): a sum offered to a company or act from an expense
// line of an approved budget, for its engagement's production. Drafted and offered by the treasurer;
// the company's answer is recorded; accepted, it counts as committed on its line until it is closed.
// The company is an opaque Companies id, named through core.record-resolver so neither module imports the other.
import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { all, can, first, inAccountScope, inOwnUnits, newId, nowMs, refuse, today, usePoint, useSetting, type Actor, type UnitView } from '#kit'
import { previousDate } from '#kit/clock'
import { budgetLines, leftAfterPending, requireLine } from './budgets'
import { lumpSumClaim } from './award-claims'
import { tellContacts } from './award-contacts'
import { PAID_AS, type AWARD_STATES } from './db/schema'

const SECOND = 1000 // not-policy: settings are whole seconds
const DAY = 86_400_000 // not-policy: a day in milliseconds
const MOST_COMPANIES = 500 // not-policy: one picker's worth of companies

export type AwardState = (typeof AWARD_STATES)[number]

export const awardFields = z.object({
  productionId: z.string().min(1),
  companyId: z.string().min(1),
  lineId: z.string().min(1),
  title: z.string().trim().min(1).max(80), // not-policy: the column's bound
  amountMinor: z.number().int().min(1),
  paidAs: z.enum(PAID_AS),
  conditions: z.string().trim().max(2000).nullable(), // not-policy: the column's bound
  claimBy: z.iso.date().nullable(),
}).strict()
export type AwardFields = z.infer<typeof awardFields>

export interface Award extends Omit<AwardFields, 'conditions'> {
  id: string
  conditions: string | null
  companyName: string | null
  productionTitle: string
  lineName: string
  budgetId: string
  budgetName: string
  currency: string
  state: AwardState
  respondBy: string | null
  note: string | null
  offeredAt: number | null
  respondedAt: number | null
  closedAt: number | null
  /** Approved on claims against it (BC-39, BC-40). */
  claimedMinor: number
}

const COLUMNS = `a.id, a.production_id AS productionId, a.company_id AS companyId, a.line_id AS lineId, a.title, a.amount_minor AS amountMinor,
  a.paid_as AS paidAs, a.conditions, a.claim_by AS claimBy, a.state, a.respond_by AS respondBy, a.note, a.offered_at AS offeredAt,
  a.responded_at AS respondedAt, a.closed_at AS closedAt, a.claimed_minor AS claimedMinor, p.title AS productionTitle, l.name AS lineName, b.id AS budgetId, b.name AS budgetName, b.currency`
const FROM = `FROM budgets_awards a JOIN core_productions p ON p.id = a.production_id
  JOIN budgets_lines l ON l.id = a.line_id JOIN budgets_budgets b ON b.id = l.budget_id`
const ORDER = "CASE a.state WHEN 'offered' THEN 0 WHEN 'accepted' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, a.created_at DESC" // not-policy: list order
const CHANGED = { code: 'budgets.award.changed', reason: 'This award changed while you were looking at it.' }

interface Resolver {
  resolve: (id: string) => Promise<{ title: string } | null>
  choices?: (limit: number) => Promise<{ id: string, title: string }[]>
}
const companies = async (): Promise<Resolver | undefined> => (await usePoint<Resolver>('core.record-resolver')).find(r => r.id === 'companies.company')?.value

/** The companies an award may go to; none while Companies is off. */
export async function companyChoices(): Promise<{ id: string, title: string }[]> {
  return (await (await companies())?.choices?.(MOST_COMPANIES)) ?? []
}

/** The name of the company an award goes to, for a claim made for it; empty while Companies is off. */
export async function awardCompanyName(awardId: string): Promise<string> {
  const award = await first<{ companyId: string }>('SELECT company_id AS companyId FROM budgets_awards WHERE id = ?', awardId)
  return (award && (await (await companies())?.resolve(award.companyId))?.title) ?? ''
}

async function named(rows: Omit<Award, 'companyName'>[]): Promise<Award[]> {
  const resolver = await companies()
  return Promise.all(rows.map(async r => ({ ...r, companyName: (await resolver?.resolve(r.companyId))?.title ?? null })))
}

export async function listAwards(filter: { productionId?: string } = {}): Promise<Award[]> {
  const where = filter.productionId ? 'WHERE a.production_id = ?' : ''
  return named(await all<Omit<Award, 'companyName'>>(`SELECT ${COLUMNS} ${FROM} ${where} ORDER BY ${ORDER}`, ...(filter.productionId ? [filter.productionId] : [])))
}

export async function requireAward(id: string | undefined): Promise<Award> {
  const row = id ? await first<Omit<Award, 'companyName'>>(`SELECT ${COLUMNS} ${FROM} WHERE a.id = ?`, id) : null
  if (!row) refuse('core.not-found', 'There is no such award.', { status: 404 })
  return (await named([row!]))[0]!
}

const field = (name: string, code: string, reason: string, status = 422) => refuse(code, reason, { status, fields: { [name]: code } }) // not-policy: HTTP status

async function checkFields(input: AwardFields): Promise<void> {
  if (!await first('SELECT 1 FROM core_productions WHERE id = ?', input.productionId)) field('productionId', 'core.not-found', 'There is no such production.', 404) // not-policy: HTTP status
  if (!await (await companies())?.resolve(input.companyId)) field('companyId', 'core.not-found', 'There is no such company.', 404) // not-policy: HTTP status
  const { budget, line } = await requireLine(input.lineId)
  if (budget.state !== 'approved' || line.kind !== 'expense' || line.archivedAt)
    field('lineId', 'budgets.award.line', 'Award from a spending line of an approved budget.')
  if (input.claimBy && input.claimBy < await today()) field('claimBy', 'budgets.award.claim-by', 'The last day to claim cannot have passed.')
}

const VALUES = (i: AwardFields) => [i.productionId, i.companyId, i.lineId, i.title, i.amountMinor, i.paidAs, i.conditions || null, i.claimBy]
const SETS = 'production_id = ?, company_id = ?, line_id = ?, title = ?, amount_minor = ?, paid_as = ?, conditions = ?, claim_by = ?'

export async function createAward(unit: UnitView, actor: Actor, input: AwardFields): Promise<string> {
  await checkFields(input)
  const id = newId('bfa')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO budgets_awards (id, production_id, company_id, line_id, title, amount_minor, paid_as, conditions, claim_by, state, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
    params: [id, ...VALUES(input), actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'create', record: ['budgets.award', id], detail: { amountMinor: input.amountMinor } })
  return id
}

/** A draft changes freely, and whoever changes it drafted it (C4); once offered, its terms are what the company was offered. */
export async function updateAward(unit: UnitView, actor: Actor, award: Award, input: AwardFields): Promise<void> {
  if (award.state !== 'draft') refuse('budgets.award.offered', 'This award has been offered, so its terms stay as they are. Withdraw it and offer another.', { status: 409 })
  await checkFields(input)
  unit.add({ sql: `UPDATE budgets_awards SET ${SETS}, created_by = ?, updated_at = ? WHERE id = ? AND state = 'draft'`, params: [...VALUES(input), actor.accountId ?? null, nowMs(), award.id] }).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['budgets.award', award.id] })
}

export function removeAward(unit: UnitView, award: Award): void {
  if (award.state !== 'draft') refuse('budgets.award.offered', 'Only a draft award can be deleted; withdraw an offered one.', { status: 409 })
  unit.add({ sql: "DELETE FROM budgets_awards WHERE id = ? AND state = 'draft'", params: [award.id] }).expect(1, CHANGED)
  unit.audit({ action: 'delete', record: ['budgets.award', award.id] })
}

export type AwardStep = 'offer' | 'withdraw' | 'accept' | 'decline' | 'close'
const MOVES: Record<AwardStep, { from: AwardState[], to: AwardState }> = {
  offer: { from: ['draft'], to: 'offered' },
  withdraw: { from: ['offered'], to: 'withdrawn' },
  accept: { from: ['offered'], to: 'accepted' },
  decline: { from: ['offered'], to: 'declined' },
  close: { from: ['accepted'], to: 'closed' },
}
const STAMP: Record<AwardStep, string> = {
  offer: 'offered_by = ?3, offered_at = ?4, respond_by = ?5', // exact-account: stamps who acted, not a read
  withdraw: 'closed_at = ?4',
  accept: 'responded_by = ?3, responded_at = ?4', // exact-account: stamps who acted, not a read
  decline: 'responded_by = ?3, responded_at = ?4', // exact-account: stamps who acted, not a read
  close: 'closed_at = ?4',
}

/** The date a duration setting's whole days after `on`. */
async function daysAfter(on: string, key: 'budgets.awards.respond-within' | 'budgets.awards.remind-before'): Promise<string> {
  const within = await useSetting(key) as number
  return previousDate(on, -Math.ceil(within * SECOND / DAY))
}
const respondBy = async (): Promise<string> => daysAfter(await today(), 'budgets.awards.respond-within')

/**
 * Ruling 10, C3 at the offer: an award that would take its line over, counting pending claims and the
 * line's other offers, is offered only by a holder of claim.approve-any.
 */
async function checkWithinBudget(actor: Actor, award: Award): Promise<void> {
  const { budget } = await requireLine(award.lineId)
  const line = (await budgetLines(budget)).lines.find(l => l.id === award.lineId)
  const offered = await first<{ total: number }>("SELECT coalesce(sum(amount_minor), 0) AS total FROM budgets_awards WHERE line_id = ? AND state = 'offered' AND id <> ?", award.lineId, award.id)
  const overMinor = award.amountMinor - ((line ? leftAfterPending(line.figures) : 0) - (offered?.total ?? 0))
  if (overMinor > 0 && !(await can(actor, 'budgets.claim.approve-any')).allowed)
    refuse('budgets.award.over-budget', 'Offering this would take the line over budget, so the treasurer offers it.', { status: 409, detail: { overMinor: String(overMinor) }, remedy: 'Ask the treasurer to offer it, or lower the amount.' })
}

const SECOND_PERSON = {
  code: 'budgets.award.second',
  reason: 'This award is more than one person may commit alone, so a treasurer other than whoever drafted it offers it.',
  remedy: 'Ask the treasurer to offer it, or lower the amount.',
}

/** Ruling 10, C4 at the offer: above the threshold, a holder of claim.approve-any who did not draft the terms. */
async function checkSecondPerson(unit: UnitView, actor: Actor, award: Award): Promise<void> {
  const above = await useSetting('budgets.claims.second-approval-above') as number | null
  if (above === null || award.amountMinor <= above) return
  if (!actor.accountId || !(await can(actor, 'budgets.claim.approve-any')).allowed) refuse(SECOND_PERSON.code, SECOND_PERSON.reason, { status: 403, remedy: SECOND_PERSON.remedy })
  unit.add(sql`UPDATE budgets_awards SET updated_at = updated_at WHERE id = ${award.id} AND state = 'draft' AND amount_minor = ${award.amountMinor}
    AND (created_by IS NULL OR NOT ${inAccountScope('created_by', actor.accountId!)})`).expect(1, SECOND_PERSON)
}

/**
 * Part 3 by hand. Offering needs the line still live; withdrawing needs a note. Accepting or declining
 * records the company's answer, given to whoever looks after awards; a lump sum accepted is claimed at once (BC-40).
 */
export async function moveAward(unit: UnitView, actor: Actor, award: Award, { step, note }: { step: AwardStep, note: string | null }): Promise<void> {
  const move = MOVES[step]
  if (!move.from.includes(award.state)) refuse('budgets.award.wrong-state', 'This award cannot do that now.', { status: 409, detail: { state: award.state } })
  if (step === 'withdraw' && !note) field('note', 'budgets.award.note-needed', 'Say why the award is withdrawn.')
  if (step === 'offer') {
    await checkFields(award)
    await checkWithinBudget(actor, award)
    await checkSecondPerson(unit, actor, award)
  }
  const answerBy = step === 'offer' ? await respondBy() : null
  unit.add({
    sql: `UPDATE budgets_awards SET state = ?1, ${STAMP[step]}, note = coalesce(?6, note), updated_at = ?4 WHERE id = ?7 AND state = ?2`,
    params: [move.to, award.state, actor.accountId ?? null, nowMs(), answerBy, note, award.id],
  }).expect(1, CHANGED)
  if (answerBy) await tellContacts(unit, award, answerBy)
  unit.audit({ action: 'state', record: ['budgets.award', award.id], detail: { from: award.state, to: move.to } })
  if (step === 'accept' && award.paidAs === 'lump-sum') await lumpSumClaim(unit, actor, award)
  const announced = { offer: 'budgets.award.offered', accept: 'budgets.award.accepted', decline: 'budgets.award.declined' } as const
  if (step in announced) {
    unit.announce(announced[step as keyof typeof announced], { awardId: award.id, productionId: award.productionId, companyId: award.companyId, amountMinor: award.amountMinor }, { record: ['budgets.award', award.id] })
  }
}

/** The daily task: an accepted award past its last day to claim closes, so it stops counting as committed. */
export async function closeLapsedAwards(unit: UnitView, on: string): Promise<void> {
  const at = nowMs()
  // A claim made in time but not yet decided keeps its award open, so it can still be approved.
  const undecided = "NOT EXISTS (SELECT 1 FROM budgets_claims c WHERE c.award_id = budgets_awards.id AND c.state IN ('submitted', 'returned'))"
  const lapsed = await all<{ id: string }>(`SELECT id FROM budgets_awards WHERE state = 'accepted' AND claim_by IS NOT NULL AND claim_by < ? AND ${undecided}`, on)
  if (!lapsed.length) return
  unit.add({ sql: `UPDATE budgets_awards SET state = 'closed', closed_at = ?1, updated_at = ?1 WHERE id IN (SELECT value FROM json_each(?2)) AND state = 'accepted' AND ${undecided}`, params: [at, JSON.stringify(lapsed.map(a => a.id))] })
  unit.audit(lapsed.map(({ id }) => ({ action: 'state' as const, record: ['budgets.award', id] as [string, string], detail: { from: 'accepted', to: 'closed' } })))
}

/** Reminds the contacts once of an offer still unanswered within budgets.awards.remind-before of its day to answer by (BC-39). */
export async function remindUnanswered(on: string): Promise<void> {
  const until = await daysAfter(on, 'budgets.awards.remind-before')
  const due = (await listAwards()).filter(a => a.state === 'offered' && a.respondBy && a.respondBy >= on && a.respondBy <= until)
  await inOwnUnits(due, (unit, award) => tellContacts(unit, award, award.respondBy!, `award-reminder:${award.id}`), { event: 'budgets.award-reminder-failed', what: 'award' })
}

/** Offered or accepted awards on a budget's lines, which keep it from closing. */
export async function openAwardsOn(budgetId: string): Promise<number> {
  return (await first<{ n: number }>("SELECT count(*) AS n FROM budgets_awards WHERE state IN ('offered', 'accepted') AND line_id IN (SELECT id FROM budgets_lines WHERE budget_id = ?)", budgetId))!.n
}
