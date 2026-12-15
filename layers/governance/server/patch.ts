// The SET list of an update from a patch: each defined field to its column, booleans as 0 and 1, and
// `archived` to archived_at now or null.
import { z } from 'zod'
import { nowMs } from '#kit'

/** A text field that may be left empty: empty becomes null. */
export const optionalText = (max: number) => z.string().trim().max(max).transform(v => v || null).nullable().optional()

export function patchSets(patch: Record<string, unknown>, columns: Record<string, string>): { sets: string[], params: unknown[] } {
  const sets: string[] = []
  const params: unknown[] = []
  for (const [key, column] of Object.entries(columns)) {
    const value = patch[key]
    if (value === undefined) continue
    sets.push(`${column} = ?`)
    params.push(typeof value === 'boolean' ? (value ? 1 : 0) : Array.isArray(value) ? JSON.stringify(value) : value ?? null)
  }
  if (patch.archived !== undefined) {
    sets.push('archived_at = ?')
    params.push(patch.archived ? nowMs() : null)
  }
  return { sets, params }
}
