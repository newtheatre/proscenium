// Setup: done once someone has saved the financial year or VAT registration; both have defaults, so it is optional.
import { first } from '#kit'

export default {
  to: '/admin/modules/finance?setting=finance.year.starts',
  required: false,
  order: 20, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM core_setting_changes WHERE key IN (\'finance.year.starts\', \'finance.tax.registered\') LIMIT 1'),
}
