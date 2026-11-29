// Scottish STV (C2): ranked preferences, any number of seats; one seat is the alternative vote.
import { countStv } from '../../counting/stv'
import { distinctKnown, withUnfilled } from '../../methods'
import type { CountingMethod } from '../../points/method'

export default {
  id: 'stv',
  version: 'scottish-2007.1',
  ballot: 'ranked',
  validate: distinctKnown,
  count: (ballots, contest, ties) => withUnfilled(countStv(ballots, contest, ties), contest),
} satisfies CountingMethod
