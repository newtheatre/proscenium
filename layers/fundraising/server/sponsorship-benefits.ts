// S1: what a sponsorship owes the sponsor, as a checklist. Each benefit is ticked when delivered and
// can be unticked if ticked by mistake. A finished sponsorship's list no longer changes.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, type Actor, type UnitView } from '#kit'
import type { Sponsorship } from './sponsorships'

export const BENEFIT_KINDS = 'fundraising.benefit-kind'

export const benefitFields = z.object({
  kindTermId: z.string().min(1),
  detail: z.string().trim().max(200).nullable(), // not-policy: the column's bound
  quantity: z.number().int().min(1).max(10000), // not-policy: shape bound
  dueOn: z.iso.date().nullable(),
}).strict()
export type BenefitFields = z.infer<typeof benefitFields>

export interface Benefit extends BenefitFields { id: string, kind: string, deliveredAt: number | null, deliveredByName: string | null }

export async function benefitsOf(sponsorshipId: string): Promise<Benefit[]> {
  return all<Benefit>(
    `SELECT b.id, b.kind_term_id AS kindTermId, t.label AS kind, b.detail, b.quantity, b.due_on AS dueOn, b.delivered_at AS deliveredAt, a.name AS deliveredByName
      FROM fundraising_sponsorship_benefits b JOIN core_terms t ON t.id = b.kind_term_id LEFT JOIN core_accounts a ON a.id = b.delivered_by
      WHERE b.sponsorship_id = ? ORDER BY b.due_on IS NULL, b.due_on, b.created_at`, sponsorshipId) // not-policy: list order
}

const OPEN = "(SELECT 1 FROM fundraising_sponsorships s WHERE s.id = b.sponsorship_id AND s.state NOT IN ('withdrawn', 'lapsed'))"
const FINISHED = { code: 'fundraising.sponsorship.closed', reason: 'This sponsorship has finished, so it cannot change.' }

function checkOpen(s: Sponsorship): void {
  if (s.state === 'withdrawn' || s.state === 'lapsed') refuse(FINISHED.code, FINISHED.reason, { status: 409 })
}

async function checkKind(input: BenefitFields): Promise<void> {
  if (!await first('SELECT 1 FROM core_terms WHERE id = ? AND vocabulary_key = ?', input.kindTermId, BENEFIT_KINDS))
    refuse('core.not-found', 'There is no such kind of benefit.', { status: 404, fields: { kindTermId: 'core.not-found' } })
}

export async function addBenefit(unit: UnitView, s: Sponsorship, input: BenefitFields): Promise<string> {
  checkOpen(s)
  await checkKind(input)
  const id = newId('gsb')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_sponsorship_benefits (id, sponsorship_id, kind_term_id, detail, quantity, due_on, created_at, updated_at)
      SELECT ?, s.id, ?, ?, ?, ?, ?, ? FROM fundraising_sponsorships s WHERE s.id = ? AND s.state NOT IN ('withdrawn', 'lapsed')`,
    params: [id, input.kindTermId, input.detail || null, input.quantity, input.dueOn, at, at, s.id],
  }).expect(1, FINISHED)
  unit.audit({ action: 'create', record: ['fundraising.sponsorship', s.id], detail: { benefit: id } })
  return id
}

export async function changeBenefit(unit: UnitView, s: Sponsorship, benefitId: string, input: BenefitFields): Promise<void> {
  checkOpen(s)
  await checkKind(input)
  unit.add({
    sql: `UPDATE fundraising_sponsorship_benefits AS b SET kind_term_id = ?, detail = ?, quantity = ?, due_on = ?, updated_at = ? WHERE b.id = ? AND b.sponsorship_id = ? AND EXISTS ${OPEN}`,
    params: [input.kindTermId, input.detail || null, input.quantity, input.dueOn, nowMs(), benefitId, s.id],
  }).expect(1, FINISHED)
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', s.id], detail: { benefit: benefitId } })
}

/** Ticks a benefit as delivered, or unticks it. */
export function deliverBenefit(unit: UnitView, actor: Actor, s: Sponsorship, tick: { benefitId: string, delivered: boolean }): void {
  const { benefitId, delivered } = tick
  checkOpen(s)
  const at = nowMs()
  unit.add({
    sql: `UPDATE fundraising_sponsorship_benefits AS b SET delivered_at = ?, delivered_by = ?, updated_at = ?
      WHERE b.id = ? AND b.sponsorship_id = ? AND (b.delivered_at IS NULL) = ? AND EXISTS ${OPEN}`,
    params: [delivered ? at : null, delivered ? actor.accountId ?? null : null, at, benefitId, s.id, delivered ? 1 : 0],
  }).expect(1, { code: 'fundraising.sponsorship.benefit-changed', reason: 'This benefit changed while you were looking at it.' })
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', s.id], detail: { benefit: benefitId, delivered } })
}

export function removeBenefit(unit: UnitView, s: Sponsorship, benefitId: string): void {
  checkOpen(s)
  unit.add({
    sql: `DELETE FROM fundraising_sponsorship_benefits AS b WHERE b.id = ? AND b.sponsorship_id = ? AND b.delivered_at IS NULL AND EXISTS ${OPEN}`,
    params: [benefitId, s.id],
  }).expect(1, { code: 'fundraising.sponsorship.benefit-delivered', reason: 'Untick a delivered benefit before removing it.' })
  unit.audit({ action: 'delete', record: ['fundraising.sponsorship', s.id], detail: { benefit: benefitId } })
}
