// Two accounts merging: their nominations and votes in one election (part 2, M1 and M2).
import type { MergeHandler } from '#kit'
import { mergeElections, undoMergeElections } from '../../merge'

export default {
  merge: (unit, ref) => mergeElections(unit, ref),
  undo: (unit, ref) => undoMergeElections(unit, ref),
} satisfies MergeHandler
