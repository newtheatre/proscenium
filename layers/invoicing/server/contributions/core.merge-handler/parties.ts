// A person party follows its account on merge (part 2, "Erasure and merge"): terms and invoices are
// found by party_id, which is not an account column, so the kit's move does not carry it.
import type { MergeHandler } from '#kit'
import { joinPersonParties, partPersonParties } from '../../party-merge'

export default {
  merge: (unit, ref) => joinPersonParties(unit, ref),
  undo: (unit, ref) => partPersonParties(unit, ref),
} satisfies MergeHandler
