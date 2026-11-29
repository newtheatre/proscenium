// Call kinds (part 6): terms of the core vocabulary rehearsals.call-kind, each booking its room for a
// Spaces purpose. A starting kind uses its starting purpose and any other kind Rehearsal, until the
// theatre points it elsewhere (rehearsals_kind_purposes, C1).
import { sql } from 'drizzle-orm'
import { all, first, nowMs, refuse, type UnitView } from '#kit'
import { CALL_KINDS, CALL_KIND_VOCABULARY, DEFAULT_PURPOSE } from '../shared/states'

export interface Kind { id: string, slug: string, label: string, retired: boolean, purposeSlug: string }

const STARTING = new Map<string, string>(CALL_KINDS.map(k => [k.slug, k.purpose]))

const SELECT_KIND = 'SELECT t.id, t.slug, t.label, t.retired_at, p.purpose_slug FROM core_terms t LEFT JOIN rehearsals_kind_purposes p ON p.term_id = t.id'

interface KindRow { id: string, slug: string, label: string, retired_at: number | null, purpose_slug: string | null }
const toKind = (row: KindRow): Kind => ({ id: row.id, slug: row.slug, label: row.label, retired: row.retired_at !== null, purposeSlug: row.purpose_slug ?? STARTING.get(row.slug) ?? DEFAULT_PURPOSE })

export async function getKind(termId: string): Promise<Kind | null> {
  const row = await first<KindRow>(
    `${SELECT_KIND} WHERE t.id = ? AND t.vocabulary_key = ?`, termId, CALL_KIND_VOCABULARY)
  return row ? toKind(row) : null
}

/** C4: the kind exists and is in use. A call that keeps a retired kind it already had is not asked again (L3). */
export async function requireKind(termId: string, keeping = false): Promise<Kind> {
  const kind = await getKind(termId)
  if (!kind || (kind.retired && !keeping)) refuse('rehearsals.rule', 'Choose a call kind that is in use.', { status: 422, fields: { kindTermId: 'Choose a call kind that is in use.' }, detail: { rule: 'C4' } })
  return kind!
}

/** B7: the Spaces purpose a kind's room booking uses. A purpose missing or retired in Spaces refuses the room. */
export async function purposeOf(kind: Kind): Promise<string> {
  const row = await first<{ id: string }>('SELECT id FROM spaces_purposes WHERE slug = ? AND state = \'active\'', kind.purposeSlug)
  if (!row) refuse('rehearsals.room', `The room purpose for ${kind.label} is missing in Spaces.`, { status: 422, remedy: 'An admin checks the call kinds and the purpose each uses.', detail: { spaces: 'spaces.request.purpose-unknown' } })
  return row!.id
}

/** C1: every call kind with the purpose its rooms are booked for, and the Spaces purposes to choose from. */
export async function kindsWithPurposes(): Promise<{ kinds: Kind[], purposes: { slug: string, name: string }[] }> {
  const rows = await all<KindRow>(`${SELECT_KIND}
    WHERE t.vocabulary_key = ? AND t.merged_into_id IS NULL ORDER BY t.retired_at IS NOT NULL, t.sort, t.label COLLATE NOCASE`, CALL_KIND_VOCABULARY)
  const kinds = rows.map(toKind)
  const purposes = await all<{ slug: string, name: string }>('SELECT slug, name FROM spaces_purposes WHERE state = \'active\' ORDER BY tier, name COLLATE NOCASE')
  return { kinds, purposes }
}

/** RH-06, C1: point a call kind at a Spaces purpose; calls made from now on book their rooms for it. */
export async function setKindPurpose(unit: UnitView, termId: string, purposeSlug: string): Promise<void> {
  const kind = await getKind(termId)
  if (!kind) refuse('core.not-found', 'There is no such call kind.', { status: 404 })
  const UNKNOWN = 'Choose a room purpose that is in use in Spaces.'
  if (!await first('SELECT 1 FROM spaces_purposes WHERE slug = ? AND state = \'active\'', purposeSlug)) refuse('rehearsals.room', UNKNOWN, { status: 422, fields: { purposeSlug: UNKNOWN }, detail: { spaces: 'spaces.request.purpose-unknown' } })
  unit.add(sql`INSERT INTO rehearsals_kind_purposes (term_id, purpose_slug, updated_at) VALUES (${termId}, ${purposeSlug}, ${nowMs()})
    ON CONFLICT (term_id) DO UPDATE SET purpose_slug = excluded.purpose_slug, updated_at = excluded.updated_at`)
  unit.audit({ action: 'update', record: ['core.vocabulary', CALL_KIND_VOCABULARY], detail: { kind: kind!.slug, purpose: purposeSlug } })
}
