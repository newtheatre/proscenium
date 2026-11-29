// The breakdown (part 5, RH-08, RH-09): the script's units, pasted as lines, and who is in each.
import { z } from 'zod'
import { UNIT_STATES } from './states'
import { id, words } from './fields'

const LABEL = 40 // not-policy: part 2's bound
const NAME = 120 // not-policy: part 2's bound
const GROUP = 40 // not-policy: part 2's bound

const fields = {
  label: z.string().trim().min(1).max(LABEL),
  name: words(NAME),
  groupLabel: words(GROUP),
  pages: words(20), // not-policy: part 2's bound
  minutes: z.number().int().positive().nullish().transform(v => v ?? null),
}

export const unitInput = z.object(fields).strict()
export type UnitInput = z.infer<typeof unitInput>

export const unitChange = z.object({ ...fields, state: z.enum(UNIT_STATES) }).partial().strict()
export type UnitChange = z.infer<typeof unitChange>

export const unitImport = z.object({ lines: z.string().min(1).max(20000) }).strict() // not-policy: a long script's breakdown, pasted
export const unitOrder = z.object({ ids: z.array(id).min(1).max(500) }).strict() // not-policy: far beyond any script's units

export const unitPeopleInput = z.object({
  people: z.array(z.object({ accountId: id, part: words(60) }).strict()).max(500), // not-policy: part 2's bound; far beyond any team
}).strict()
export type UnitPeopleInput = z.infer<typeof unitPeopleInput>

export interface ParsedUnit { label: string, name: string | null, groupLabel: string | null }

/**
 * Pasted lines as units: "1.1 Elsinore battlements" is a label and a name, split at the first tab if
 * the line has one (a spreadsheet's columns), else at the first space. A line ending in a colon,
 * such as "Act 1:", names the group of the lines after it. Blank lines are skipped.
 */
export function parseUnitLines(text: string): ParsedUnit[] {
  const out: ParsedUnit[] = []
  let group: string | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.endsWith(':')) {
      group = line.slice(0, -1).trim().slice(0, GROUP) || null
      continue
    }
    const at = line.includes('\t') ? line.indexOf('\t') : line.indexOf(' ')
    const label = (at < 0 ? line : line.slice(0, at)).trim().slice(0, LABEL)
    const name = at < 0 ? null : line.slice(at + 1).trim().slice(0, NAME) || null
    out.push({ label, name, groupLabel: group })
  }
  return out
}
