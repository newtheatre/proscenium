// companies.comps-contact (part 13, CT4): a live contact of a company whose complimentary tickets
// arrangement is live. Read from the tables, so ending either ends the right to ask at once.
import { defineFact, first, today } from '#kit'
import { LIVE_ARRANGEMENT } from '../comp-arrangements'
import { mayAsk } from '../comp-asks'
import { liveContacts } from '../contacts'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId || record?.type !== 'companies.company') return false
  return mayAsk(record.id, actor.accountId)
}, {
  holders: async (record) => {
    if (record?.type !== 'companies.company') return []
    const live = await first(`SELECT 1 FROM companies_comp_arrangements a WHERE a.company_id = ? AND ${LIVE_ARRANGEMENT}`, record.id, await today())
    return live ? liveContacts(record.id) : []
  },
})
