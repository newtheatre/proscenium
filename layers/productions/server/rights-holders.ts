// Rights holders (part 2, PD-20): the publishers and agents a theatre licenses from. A licensing address is
// kept as personal data, since it may be a person's, and staff find it for a data request by the address.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { RIGHTS_LIMITS } from '../shared/rights'
import type { HolderRow } from '../shared/rights'
import { setsFrom } from './patch'

const optional = (max: number) => z.string().trim().max(max).transform(v => v || null).nullable().optional()

export const holderInput = z.object({
  name: z.string().trim().min(1).max(RIGHTS_LIMITS.holderName),
  website: z.string().trim().max(300).refine(v => !v || v.startsWith('https://'), 'Give an address starting https://.').transform(v => v || null).nullable().optional(), // not-policy: a sensible length for an address
  licensingEmail: z.union([z.email().trim().toLowerCase(), z.literal('')]).transform(v => v || null).nullable().optional(),
  note: optional(RIGHTS_LIMITS.holderNote),
})
export const holderPatch = holderInput.partial().extend({ archived: z.boolean().optional() })

type Row = Omit<HolderRow, 'archived'> & { archivedAt: number | null }
const SELECT = `SELECT h.id, h.name, h.website, h.licensing_email AS licensingEmail, h.note, h.archived_at AS archivedAt,
    (SELECT count(*) FROM productions_licences l WHERE l.rights_holder_id = h.id) AS licences
  FROM productions_rights_holders h`
const shape = ({ archivedAt, ...r }: Row): HolderRow => ({ ...r, archived: archivedAt !== null })

export async function listHolders(): Promise<HolderRow[]> {
  return (await all<Row>(`${SELECT} ORDER BY h.archived_at IS NOT NULL, h.name COLLATE NOCASE`)).map(shape)
}

export async function requireHolder(id: string): Promise<HolderRow> {
  const row = await first<Row>(`${SELECT} WHERE h.id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no such rights holder.', { status: 404 })
  return shape(row!)
}

const NAME_TAKEN = { code: 'productions.rights-holder.name-taken', reason: 'Another rights holder already has that name.', remedy: 'Choose another name, or restore the archived one.', fields: { name: 'Already taken.' } }

export function addHolder(unit: UnitView, input: z.infer<typeof holderInput>): string {
  const id = newId('prh')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO productions_rights_holders (id, name, website, licensing_email, note, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM productions_rights_holders WHERE name = ? AND archived_at IS NULL)`,
    params: [id, input.name, input.website ?? null, input.licensingEmail ?? null, input.note ?? null, at, at, input.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'create', record: ['productions.rights-holder', id], detail: {} })
  return id
}

const COLUMNS = { name: 'name', website: 'website', licensingEmail: 'licensing_email', note: 'note' } as const

/** Changes, archives or restores a holder; a restore is refused while an unarchived one has its name. */
export function changeHolder(unit: UnitView, holder: HolderRow, patch: z.infer<typeof holderPatch>): void {
  const { sets, params } = setsFrom(patch, COLUMNS)
  if (patch.archived !== undefined) {
    sets.push('archived_at = ?')
    params.push(patch.archived ? nowMs() : null)
  }
  if (!sets.length) return
  unit.add({
    sql: `UPDATE productions_rights_holders SET ${sets.join(', ')}, updated_at = ? WHERE id = ?
          AND (? = 1 OR NOT EXISTS (SELECT 1 FROM productions_rights_holders o WHERE o.id <> productions_rights_holders.id AND o.name = ? AND o.archived_at IS NULL))`,
    params: [...params, nowMs(), holder.id, patch.archived ? 1 : 0, patch.name ?? holder.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'update', record: ['productions.rights-holder', holder.id], detail: { fields: Object.keys(patch) } })
}
