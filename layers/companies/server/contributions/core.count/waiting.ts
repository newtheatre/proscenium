// How many engagements wait on a query, an approval, a settlement, guest names or an answer: the console card's count.
import { countWaiting } from '../../waiting'

export default {
  value: () => countWaiting(),
}
