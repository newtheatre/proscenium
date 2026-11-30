// programme-planning.settle-people (spec part 2, "Merging two accounts"): one row stays where both were on an entry.
import type { MergeHandler } from '#kit'
import { settlePeople } from '../../people'

export default {
  merge: (unit, ref) => settlePeople(unit, ref),
} satisfies MergeHandler
