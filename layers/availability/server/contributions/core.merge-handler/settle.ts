// availability.settle-merge (part 2, "Merge"): of two rows a person holds once, the further along stays.
import type { MergeHandler } from '#kit'
import { settleMerge } from '../../merge'

export default {
  merge: (unit, ref) => settleMerge(unit, ref),
} satisfies MergeHandler
