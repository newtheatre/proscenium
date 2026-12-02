// GV-19: holders in office today as a Communications audience. Communications is a soft dependency, so
// its contract is typed here. A committee is small, so its ids are paged from memory in id order.
import { holdsOffice, officeHolders, type Office } from './office'

const PAGE = 500 // not-policy: subjects a page, as Communications' own sources page

type Params = Record<string, string | number | undefined>

export function officeAudience(label: string, param: 'body' | 'post') {
  const office = (params: Params): Office => (param === 'body' ? { body: String(params.body) } : { post: String(params.post) })
  return {
    label,
    side: 'members' as const,
    parameters: { [param]: { kind: 'record' as const, type: `governance.${param}`, label: `governance.audiences.parameters.${param}` } },
    notices: false,
    ability: 'governance.term.view',
    abilityOn: param,
    count: async (params: Params) => (await officeHolders(office(params))).length,
    async page(params: Params, cursor: string | null) {
      const ids = (await officeHolders(office(params))).filter(id => cursor === null || id > cursor)
      const taken = ids.slice(0, PAGE)
      return { subjects: taken.map(accountId => ({ accountId })), next: ids.length > PAGE ? taken.at(-1)! : null }
    },
    includes: (params: Params, accountId: string) => holdsOffice(accountId, office(params)),
  }
}
