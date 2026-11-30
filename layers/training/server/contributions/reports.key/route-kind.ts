// How a training record was earned (W1), as a report's breakdown.
import { wordsFrom } from '#kit'
import catalogue from '../../../i18n/en-GB.json'
import { WAYS } from '../../../shared/states'

const say = wordsFrom(catalogue)

export default {
  label: 'training.report-keys.route-kind',
  async values() {
    return [...WAYS, 'direct'].map(value => ({ value, label: say(`training.report-keys.route-kinds.${value}`) }))
  },
}
