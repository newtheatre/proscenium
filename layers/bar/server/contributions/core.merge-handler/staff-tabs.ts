// Two accounts with a live staff tab each: the merged-away tab is joined to the survivor's, and
// undoing the merge parts them again (part 5).
import type { MergeHandler } from '#kit'
import { joinStaffTabs, unjoinStaffTabs } from '../../tab-merge'

export default {
  merge: (unit, ref) => joinStaffTabs(unit, ref),
  undo: (unit, ref) => unjoinStaffTabs(unit, ref),
} satisfies MergeHandler
