// How a place on a session ended, as a report's breakdown.
import { wordsFrom } from '#kit'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

export default {
  label: 'training.report-keys.place-outcome',
  async values() {
    return ['booked', 'attended', 'absent'].map(value => ({ value, label: say(`training.report-keys.place-outcomes.${value}`) }))
  },
}
