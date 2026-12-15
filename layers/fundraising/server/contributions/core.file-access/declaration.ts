// A declaration's scanned paper form (FR-24): read by whoever may read the declaration.
import { can } from '#kit'
import type { FileAccess } from '#modules/core'

export default {
  async canRead(actor, record) {
    return (await can(actor, 'fundraising.declaration.view', ['fundraising.declaration', record.id])).allowed
  },
} satisfies FileAccess
