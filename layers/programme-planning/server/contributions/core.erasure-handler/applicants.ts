// E6: an applicant erased withdraws their candidates before the registry anonymises the entries.
import type { UnitView } from '#kit'
import { withdrawErased } from '../../decisions'

export default {
  async erase(unit: UnitView, subject: { accountId?: string }) {
    if (subject.accountId) await withdrawErased(unit, subject.accountId)
  },
}
