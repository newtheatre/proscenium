// CT10: live complimentary tickets arrangements ending soon, on the console home of whoever manages them.
import { can, type Actor } from '#kit'
import { arrangementsEnding } from '../../comp-arrangements'

export default {
  async value(actor: Actor) {
    if (!(await can(actor, 'companies.comps.manage')).allowed) return 0
    return (await arrangementsEnding()).length
  },
}
