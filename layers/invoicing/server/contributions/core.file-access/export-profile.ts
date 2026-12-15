// A scheduled export's kept file: read by whoever may take exports and see the whole ledger (E-13).
import { can } from '#kit'
import type { FileAccess } from '#modules/core'

export default {
  canRead: async actor => (await can(actor, 'invoicing.export.take')).allowed && (await can(actor, 'finance.ledger.view')).allowed,
} satisfies FileAccess
