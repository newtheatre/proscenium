// U3: Productions says someone left the team, on the day the leaving date is typed.
import { defineListener } from '#kit'
import { leaveTeam } from '../lifecycle'

export default defineListener(async (event, unit) => {
  const { teamMemberId, productionId, accountId } = event.payload as { teamMemberId: string, productionId: string, accountId: string }
  await leaveTeam(unit, { teamMemberId, productionId, accountId })
})
