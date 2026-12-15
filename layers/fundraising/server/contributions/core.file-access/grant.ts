// A grant application's files (FR-49): read by whoever may see the application, never in public (GR7).
import { can } from '#kit'
import type { FileAccess } from '#modules/core'

export default {
  async canRead(actor, record) {
    return (await can(actor, 'fundraising.grant.view', ['fundraising.grant', record.id])).allowed
  },
} satisfies FileAccess
