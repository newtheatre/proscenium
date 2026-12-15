// communications.settle-subscriptions (R-34): runs before the move, and has an undo.
import type { MergeHandler } from '#kit'
import { returnSubscriptions, settleSubscriptions } from '../../merge'

export default {
  merge: (unit, ref) => settleSubscriptions(unit, ref),
  undo: (unit, ref) => returnSubscriptions(unit, ref),
} satisfies MergeHandler
