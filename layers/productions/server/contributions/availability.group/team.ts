// Availability's group of a production's whole current team (part 4). Written without
// Availability's types, because Productions only uses that module.
import { canPlanFor, groupsOfPerson, membersOf, parseGroup, plannable, PREFIX } from '../../groups'

export default {
  prefix: PREFIX['team'],
  list: (viewerId: string) => plannable('team', viewerId),
  members: (groupId: string) => membersOf(groupId),
  canPlan: async (viewerId: string, groupId: string) => {
    const g = parseGroup(groupId)
    return !!g && g.kind === 'team' && canPlanFor(viewerId, g.productionId)
  },
  groupsOf: (accountId: string) => groupsOfPerson('team', accountId),
}
