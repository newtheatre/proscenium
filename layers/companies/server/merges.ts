// Merging two companies (spec part 3, rule G5; CO-10): everything of the duplicate moves to the company
// kept, in one batch, and the duplicate is archived and marked merged. What moved is written down, so
// an undo within companies.merges.undo-for puts back exactly that, in one batch the other way.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitOfWork } from '#kit'
import { setProductionCompanyName } from '#modules/core'
import type { Company } from './companies'

export const mergeInput = z.object({ intoId: z.string().min(1) })

interface Moved { engagements: string[], contacts: string[], ended: string[], primaryId: string | null, wasArchivedAt: number | null }
export interface Merge { id: string, survivorId: string, mergedId: string, moved: Moved, createdAt: number, undoneAt: number | null }

const CHANGED = { code: 'companies.merge.changed-elsewhere', reason: 'One of these companies changed just now.', remedy: 'Reload the page and try again.' }

/** What of the duplicate moves: its engagements, its contacts (ended where the person already acts for the survivor). */
async function whatMoves(survivor: Company, merged: Company): Promise<Moved> {
  const [engagements, contacts] = await Promise.all([
    all<{ id: string }>('SELECT id FROM companies_engagements WHERE company_id = ?', merged.id),
    all<{ id: string, primary: number, both: number }>(`SELECT k.id, k.is_primary AS "primary", EXISTS (SELECT 1 FROM companies_contacts s WHERE s.company_id = ? AND s.account_id = k.account_id AND s.ended_at IS NULL) AS both
      FROM companies_contacts k WHERE k.company_id = ? AND k.ended_at IS NULL`, survivor.id, merged.id),
  ])
  return {
    engagements: engagements.map(e => e.id),
    contacts: contacts.filter(c => !c.both).map(c => c.id),
    ended: contacts.filter(c => c.both).map(c => c.id),
    primaryId: contacts.find(c => c.primary)?.id ?? null,
    wasArchivedAt: merged.archivedAt,
  }
}

/** Rule G3: the productions of these engagements, while live, carry this name. */
async function nameProductions(unit: UnitOfWork, engagementIds: string[], name: string): Promise<void> {
  const linked = await all<{ id: string }>(`SELECT DISTINCT p.id FROM companies_engagements e JOIN core_productions p ON p.id = e.production_id
    WHERE e.id IN (SELECT value FROM json_each(?)) AND e.state NOT IN ('cancelled', 'settled') AND p.state <> 'cancelled'`, JSON.stringify(engagementIds))
  for (const production of linked) await setProductionCompanyName(unit, production.id, name)
}

/** Rule G5: the duplicate's engagements and contacts join the survivor; its contacts never become its primary. */
export async function mergeCompanies(unit: UnitOfWork, actor: Actor, merged: Company, survivor: Company): Promise<string> {
  if (merged.id === survivor.id) refuse('companies.merge.same', 'A company cannot be merged into itself.', { status: 422, fields: { intoId: 'Choose another company.' } })
  if (survivor.archivedAt !== null) refuse('companies.merge.archived', `${survivor.name} is archived, so nothing can be merged into it.`, { status: 409, remedy: 'Restore it first, or merge the other way.' })
  const moved = await whatMoves(survivor, merged)
  const at = nowMs()
  const ids = JSON.stringify
  unit.add({
    sql: 'UPDATE companies_companies SET merged_into_id = ?, archived_at = coalesce(archived_at, ?), updated_at = ? WHERE id = ? AND merged_into_id IS NULL',
    params: [survivor.id, at, at, merged.id],
  }).expect(1, { code: 'companies.merge.already', reason: `${merged.name} has already been merged.`, remedy: 'Reload the page.' })
  unit.add({ sql: 'UPDATE companies_companies SET updated_at = ? WHERE id = ? AND merged_into_id IS NULL AND archived_at IS NULL', params: [at, survivor.id] }).expect(1, CHANGED)
  unit.add({ sql: 'UPDATE companies_engagements SET company_id = ?, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND company_id = ?', params: [survivor.id, at, ids(moved.engagements), merged.id] }).expect(moved.engagements.length, CHANGED)
  unit.add({ sql: 'UPDATE companies_contacts SET ended_at = ?, is_primary = 0, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND ended_at IS NULL', params: [at, at, ids(moved.ended)] }).expect(moved.ended.length, CHANGED)
  unit.add({ sql: 'UPDATE companies_contacts SET company_id = ?, is_primary = 0, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND company_id = ? AND ended_at IS NULL', params: [survivor.id, at, ids(moved.contacts), merged.id] }).expect(moved.contacts.length, CHANGED)
  const mergeId = newId('cpm')
  unit.add({
    sql: 'INSERT INTO companies_merges (id, survivor_id, merged_id, moved, merged_by, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    params: [mergeId, survivor.id, merged.id, JSON.stringify(moved), actor.accountId ?? null, at],
  })
  await nameProductions(unit, moved.engagements, survivor.publicName ?? survivor.name)
  unit.audit({ action: 'update', record: ['companies.company', survivor.id], detail: { mergeId, merged: merged.id, engagements: moved.engagements.length, contacts: moved.contacts.length } })
  unit.announce('companies.company.merged', { mergeId, survivorId: survivor.id, mergedId: merged.id, undone: false }, { record: ['companies.company', survivor.id] })
  return mergeId
}

export async function requireMerge(id: string, survivorId: string): Promise<Merge> {
  const row = await first<Omit<Merge, 'moved'> & { moved: string }>('SELECT id, survivor_id AS survivorId, merged_id AS mergedId, moved, created_at AS createdAt, undone_at AS undoneAt FROM companies_merges WHERE id = ? AND survivor_id = ?', id, survivorId)
  if (!row) refuse('core.not-found', 'There is no such merge.', { status: 404 })
  return { ...row!, moved: JSON.parse(row!.moved) as Moved }
}

/** Rule G5: within the period, everything that moved goes back, and the duplicate is a company again. */
export async function undoMerge(unit: UnitOfWork, actor: Actor, merge: Merge): Promise<void> {
  const at = nowMs()
  const periodMs = (await useSetting('companies.merges.undo-for') as number) * 1000 // not-policy: seconds to milliseconds
  if (merge.undoneAt !== null) refuse('companies.merge.undone', 'This merge has already been undone.', { status: 409, remedy: 'Reload the page.' })
  if (merge.createdAt + periodMs < at) refuse('companies.merge.too-late', 'This merge is too old to undo.', { status: 409, remedy: 'Move the engagements and contacts back by hand.' })
  const { moved } = merge
  const ids = JSON.stringify
  unit.add({ sql: 'UPDATE companies_merges SET undone_at = ?, undone_by = ? WHERE id = ? AND undone_at IS NULL', params: [at, actor.accountId ?? null, merge.id] })
    .expect(1, { code: 'companies.merge.undone', reason: 'This merge has just been undone.', remedy: 'Reload the page.' })
  unit.add({ sql: 'UPDATE companies_companies SET merged_into_id = NULL, archived_at = ?, updated_at = ? WHERE id = ? AND merged_into_id = ?', params: [moved.wasArchivedAt, at, merge.mergedId, merge.survivorId] }).expect(1, CHANGED)
  unit.add({ sql: 'UPDATE companies_companies SET updated_at = ? WHERE id = ? AND merged_into_id IS NULL', params: [at, merge.survivorId] })
    .expect(1, { code: 'companies.merge.merged-again', reason: 'The company kept has since been merged into another.', remedy: 'Undo that merge first.' })
  unit.add({ sql: 'UPDATE companies_engagements SET company_id = ?, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND company_id = ?', params: [merge.mergedId, at, ids(moved.engagements), merge.survivorId] })
  unit.add({ sql: 'UPDATE companies_contacts SET company_id = ?, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND company_id = ?', params: [merge.mergedId, at, ids(moved.contacts), merge.survivorId] })
  unit.add({ sql: 'UPDATE companies_contacts SET ended_at = NULL, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND company_id = ?', params: [at, ids(moved.ended), merge.mergedId] })
  if (moved.primaryId) unit.add({ sql: 'UPDATE companies_contacts SET is_primary = 1 WHERE id = ? AND company_id = ? AND ended_at IS NULL', params: [moved.primaryId, merge.mergedId] })
  const restored = await first<{ name: string, publicName: string | null }>('SELECT name, public_name AS publicName FROM companies_companies WHERE id = ?', merge.mergedId)
  if (restored) await nameProductions(unit, moved.engagements, restored.publicName ?? restored.name)
  unit.audit({ action: 'update', record: ['companies.company', merge.survivorId], detail: { mergeId: merge.id, undone: true } })
  unit.announce('companies.company.merged', { mergeId: merge.id, survivorId: merge.survivorId, mergedId: merge.mergedId, undone: true }, { record: ['companies.company', merge.survivorId] })
}

/** What a merge would move, for the screen to show before it is confirmed. */
export async function previewMerge(merged: Company, survivor: Company): Promise<{ engagements: number, contacts: number, ended: number }> {
  const moved = await whatMoves(survivor, merged)
  return { engagements: moved.engagements.length, contacts: moved.contacts.length, ended: moved.ended.length }
}
