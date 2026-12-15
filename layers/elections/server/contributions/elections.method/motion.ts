// A motion (C2, EL-16): yes, no or abstain, carried by its threshold of yes and no.
import { countMotion } from '../../counting/motion'
import { oneAnswer } from '../../methods'
import type { CountingMethod } from '../../points/method'

export default {
  id: 'motion',
  version: '1',
  ballot: 'motion',
  validate: oneAnswer,
  count: (ballots, contest) => countMotion(ballots, contest),
} satisfies CountingMethod
