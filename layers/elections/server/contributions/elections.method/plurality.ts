// Plurality, a block vote (C2): mark up to the number of seats; the most marks win.
import { countMarks } from '../../counting/marks'
import { atMostSeats, withUnfilled } from '../../methods'
import type { CountingMethod } from '../../points/method'

export default {
  id: 'plurality',
  version: '1',
  ballot: 'marks',
  validate: atMostSeats,
  count: (ballots, contest, ties) => withUnfilled(countMarks(ballots, contest, ties), contest),
} satisfies CountingMethod
