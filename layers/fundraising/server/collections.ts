// Collections for another charity (FR-53, SD8): cash the theatre collected on a charity's behalf.
// One person counts and records it, a second counts again and confirms the same total, and the
// date it was handed over fixes it. It is never banked, posted, counted in totals or claimed.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, today, useSetting, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { amountWords } from './words'

export const collectionFields = z.object({
  beneficiaryName: z.string().trim().min(1).max(120), // not-policy: the column's bound
  collectedOn: z.iso.date(),
  performanceId: z.string().nullable(),
  totalMinor: z.number().int().min(1),
}).strict()
export type CollectionFields = z.infer<typeof collectionFields>

export interface Collection {
  id: string
  beneficiaryName: string
  collectedOn: string
  performanceId: string | null
  totalMinor: number
  currency: string
  countedBy: string
  countedByName: string | null
  checkedBy: string | null
  checkedByName: string | null
  handedOverOn: string | null
  state: 'counted' | 'held' | 'handed-over'
}

const STATE = "CASE WHEN c.handed_over_on IS NOT NULL THEN 'handed-over' WHEN c.checked_by_id IS NOT NULL THEN 'held' ELSE 'counted' END"
const SELECT = `SELECT c.id, c.beneficiary_name AS beneficiaryName, c.collected_on AS collectedOn, c.performance_id AS performanceId,
  c.total_minor AS totalMinor, c.currency, c.counted_by_id AS countedBy, a.name AS countedByName, c.checked_by_id AS checkedBy,
  b.name AS checkedByName, c.handed_over_on AS handedOverOn, ${STATE} AS state
  FROM fundraising_collections c LEFT JOIN core_accounts a ON a.id = c.counted_by_id LEFT JOIN core_accounts b ON b.id = c.checked_by_id`

export async function listCollections(): Promise<Collection[]> {
  return all<Collection>(`${SELECT} WHERE c.beneficiary_name IS NOT NULL
    ORDER BY c.handed_over_on IS NOT NULL, c.collected_on DESC, c.created_at DESC`) // not-policy: list order
}

export async function requireCollection(id: string): Promise<Collection> {
  return await first<Collection>(`${SELECT} WHERE c.id = ? AND c.beneficiary_name IS NOT NULL`, id)
    ?? refuse('core.not-found', 'There is no collection with that reference.', { status: 404 })
}

async function requireOn(): Promise<void> {
  if (!await useSetting('fundraising.collections.enabled'))
    refuse('fundraising.collection.off', 'Collections for other charities are switched off.', { status: 409, remedy: 'Switch them on in Fundraising\'s settings.' })
}

/** The first counter records the charity, the day and what they counted. */
export async function recordCollection(unit: UnitView, actor: Actor, input: CollectionFields): Promise<string> {
  await requireOn()
  if (input.collectedOn > await today()) refuse('fundraising.collection.future', 'A collection cannot be recorded before the day it was collected.', { status: 422, fields: { collectedOn: 'fundraising.collection.future' } })
  if (input.performanceId && !await first('SELECT 1 FROM core_performances WHERE id = ?', input.performanceId))
    refuse('core.not-found', 'There is no performance with that reference.', { status: 404, fields: { performanceId: 'core.not-found' } })
  const id = newId('gco')
  unit.add({
    sql: `INSERT INTO fundraising_collections (id, collected_on, performance_id, total_minor, currency, counted_by_id, beneficiary_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, input.collectedOn, input.performanceId, input.totalMinor, await useSetting('core.locale.currency') as string, actor.accountId, input.beneficiaryName, nowMs()],
  })
  unit.audit({ action: 'create', record: ['fundraising.collection', id], detail: { totalMinor: input.totalMinor } })
  return id
}

const CHANGED = { code: 'fundraising.collection.changed', reason: 'This collection changed while you were looking at it.' }

/** SD3: a second person counts it again; their total must be the same, and they cannot be the first counter. */
export async function checkCollection(unit: UnitView, actor: Actor, c: Collection, countedMinor: number): Promise<void> {
  if (c.state !== 'counted') refuse('fundraising.collection.checked', 'This collection has already been checked.', { status: 409 })
  if (c.countedBy === actor.accountId) refuse('fundraising.collection.same-counter', 'Someone other than the first counter must check the count.', { status: 403 })
  if (countedMinor !== c.totalMinor) {
    const [recorded, counted] = [await amountWords(c.totalMinor, c.currency), await amountWords(countedMinor, c.currency)]
    refuse('fundraising.collection.counts-differ', `The first count was ${recorded} and yours is ${counted}. Count it again together.`, {
      status: 409, detail: { recorded, counted }, fields: { countedMinor: 'fundraising.collection.counts-differ' },
    })
  }
  unit.add({
    sql: `UPDATE fundraising_collections SET checked_by_id = ?1, checked_at = ?2 WHERE id = ?3 AND checked_by_id IS NULL AND counted_by_id NOT IN (${accountScopeSql('?1')}) AND total_minor = ?4`,
    params: [actor.accountId, nowMs(), c.id, countedMinor],
  }).expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['fundraising.collection', c.id], detail: { to: 'held' } })
}

/** The money reached the charity; the collection is fixed from then on. */
export async function handOver(unit: UnitView, c: Collection, handedOverOn: string): Promise<void> {
  if (c.state !== 'held') refuse('fundraising.collection.not-held', c.state === 'counted' ? 'A second person must check the count first.' : 'This collection has already been handed over.', { status: 409 })
  if (handedOverOn < c.collectedOn || handedOverOn > await today())
    refuse('fundraising.collection.hand-over-date', 'It was handed over on or after the day it was collected, and not later than today.', { status: 422, fields: { handedOverOn: 'fundraising.collection.hand-over-date' } })
  unit.add({ sql: 'UPDATE fundraising_collections SET handed_over_on = ? WHERE id = ? AND checked_by_id IS NOT NULL AND handed_over_on IS NULL', params: [handedOverOn, c.id] }).expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['fundraising.collection', c.id], detail: { to: 'handed-over', handedOverOn } })
}

/** A count recorded by mistake is removed before anyone checks it. */
export function discardCollection(unit: UnitView, c: Collection): void {
  if (c.state !== 'counted') refuse('fundraising.collection.checked', 'This collection has already been checked.', { status: 409 })
  unit.add({ sql: 'DELETE FROM fundraising_collections WHERE id = ? AND checked_by_id IS NULL', params: [c.id] }).expect(1, CHANGED)
  unit.audit({ action: 'delete', record: ['fundraising.collection', c.id] })
}

/** SD8: collections still held past the notice, oldest first. */
export async function heldTooLong(): Promise<{ count: number, oldest: string | null }> {
  const days = Math.floor(await useSetting('fundraising.collections.hand-over-notice') as number / 86400) // not-policy: seconds in a day
  const row = await first<{ count: number, oldest: string | null }>(
    `SELECT count(*) AS count, min(collected_on) AS oldest FROM fundraising_collections
      WHERE beneficiary_name IS NOT NULL AND handed_over_on IS NULL AND date(collected_on, '+' || ? || ' days') < ?`, days, await today())
  return row ?? { count: 0, oldest: null }
}
