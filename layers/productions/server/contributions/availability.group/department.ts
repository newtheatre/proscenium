// Availability's group of one department of a production's team (part 4). Written without
// Availability's types, because Productions only uses that module.
import { canPlanFor, groupsOfPerson, membersOf, parseGroup, plannable, PREFIX } from '../../groups'

export default {
  prefix: PREFIX['department'],
  list: (viewerId: string) => plannable('department', viewerId),
  members: (groupId: string) => membersOf(groupId),
  canPlan: async (viewerId: string, groupId: string) => {
    const g = parseGroup(groupId)
    return !!g && g.kind === 'department' && canPlanFor(viewerId, g.productionId)
  },
  groupsOf: (accountId: string) => groupsOfPerson('department', accountId),
}
