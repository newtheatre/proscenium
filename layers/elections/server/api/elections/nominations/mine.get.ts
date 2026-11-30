// Screen 11: the signed-in person's own nominations and their states, with any reason for a rejection
// and who they asked to support them, and the requests to support someone else still waiting for them.
import { defineRoute } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { nominationsFor } from '../../../nominations'
import { openRequestsFor, supporterLines } from '../../../supporters'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const accountId = actor.accountId!
  const [rows, lines, requests] = await Promise.all([
    nominationsFor(accountId),
    supporterLines(`SELECT id FROM elections_nominations WHERE account_id IN (${accountScopeSql('?1')})`, accountId),
    openRequestsFor(accountId),
  ])
  return { nominations: rows.map(n => ({ ...n, supporters: lines.get(n.id) ?? [] })), requests }
})
