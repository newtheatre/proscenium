// WK-9: an erased artist's works keep the credited name and lose the account link.
import type { UnitView } from '#kit'
import { eraseArtist } from '../../takedown'

export default {
  async erase(unit: UnitView, subject: { accountId?: string }) {
    if (subject.accountId) eraseArtist(unit, subject.accountId)
  },
}
