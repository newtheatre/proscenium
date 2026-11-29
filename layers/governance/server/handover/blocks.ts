// The handover-section contract's check (sections-hold-no-person): blocks are aggregates and links,
// so a block carrying an account id or an email address is refused before it is shown or stored.
import { z } from 'zod'
import type { HandoverBlock } from '../../shared/governance'

const words = z.string().max(500) // not-policy: a block's line, generous
const BLOCK = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: z.string().max(4000) }), // not-policy: a paragraph, generous
  z.object({ kind: z.literal('figures'), rows: z.array(z.object({ label: words, value: z.union([z.number(), words]), unit: words.optional() })).max(50) }), // not-policy: rows in a block
  z.object({ kind: z.literal('links'), rows: z.array(z.object({ label: words, href: z.string().max(500).regex(/^\//) })).max(50) }), // not-policy: rows in a block
])
const PERSON = [/\bacc_[0-9a-z]{26}\b/i, /[^\s@]+@[^\s@]+\.[^\s@]+/] // not-policy: the length of an id

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
  return []
}

/** The blocks as given, or an error naming why they cannot be part of a pack. */
export function checkBlocks(blocks: unknown): HandoverBlock[] {
  const parsed = z.array(BLOCK).max(20).parse(blocks) // not-policy: blocks in a section
  if (strings(parsed).some(s => PERSON.some(p => p.test(s)))) throw new Error('A handover section may not carry an account id or an email address.')
  return parsed as HandoverBlock[]
}
