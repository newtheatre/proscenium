// The till money went through, by the name it was opened under (REP-20).
import { wordsFrom } from '#kit'
import catalogue from '../../../i18n/en-GB.json'
import { tills } from '../../measures'

const say = wordsFrom(catalogue)

export default {
  label: 'payments.report-keys.till',
  values: () => tills(say('payments.report-keys.no-till')),
}
