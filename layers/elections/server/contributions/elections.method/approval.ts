// Approval voting (C2, EL-17): mark any number; the most marks win.
import { countMarks } from '../../counting/marks'
import { distinctKnown, withUnfilled } from '../../methods'
import type { CountingMethod } from '../../points/method'

export default {
  id: 'approval',
  version: '1',
  ballot: 'marks',
  validate: distinctKnown,
  count: (ballots, contest, ties) => withUnfilled(countMarks(ballots, contest, ties), contest),
} satisfies CountingMethod
