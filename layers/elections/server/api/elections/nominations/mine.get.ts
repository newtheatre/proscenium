// Screen 11: the signed-in person's own nominations and their states, with any reason for a rejection
// who they asked to support them and their photo, and the requests to support someone still waiting for them.
import { defineRoute } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { nominationsFor } from '../../../nominations'
import { photosOf } from '../../../photos'
import { openRequestsFor, supporterLines } from '../../../supporters'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const accountId = actor.accountId!
  const own = `SELECT id FROM elections_nominations WHERE account_id IN (${accountScopeSql('?1')})`
  const [rows, lines, photos, requests] = await Promise.all([nominationsFor(accountId), supporterLines(own, accountId), photosOf(own, accountId), openRequestsFor(accountId)])
  return { nominations: rows.map(n => ({ ...n, supporters: lines.get(n.id) ?? [], photo: photos.get(n.id) ?? null })), requests }
})
