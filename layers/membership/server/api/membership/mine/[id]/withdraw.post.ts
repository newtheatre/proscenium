// Withdraws one's own application before it is active (J6): it ends with reason by-holder, its charge
// is voided with any payment still being taken for it, and its form response is withdrawn.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, first, nowMs, refuse } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { withdrawSlotResponse } from '#modules/forms'
import { charger } from '../../../../charge'
import { APPLICATION_SLOT } from '../../../../schemes'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: z.object({}) }, async (event, { actor, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const mine = await first<{ responseId: string | null }>(`SELECT response_id AS responseId FROM membership_memberships WHERE id = ?1 AND state = 'pending' AND account_id IN (${accountScopeSql('?2')})`, id, actor.accountId)
  if (!mine) refuse('core.not-found', 'You have no open application with that reference.', { status: 404 })
  const at = nowMs()
  unit.add({ sql: 'UPDATE membership_memberships SET state = \'ended\', end_reason = \'by-holder\', ended_at = ?, ended_by = ?, updated_at = ? WHERE id = ? AND state = \'pending\'', params: [at, actor.accountId, at, id] })
    .expect(1, { code: 'membership.application.changed', reason: 'This application has already been dealt with.', remedy: 'Reload the page.' })
  await (await charger())?.void(unit, id!)
  if (mine.responseId) await withdrawSlotResponse(unit, { slot: APPLICATION_SLOT, responseId: mine.responseId, actorId: actor.accountId ?? null })
  unit.audit({ action: 'state', record: ['membership.membership', id!], detail: { to: 'ended', reason: 'by-holder' } })
  return { state: 'ended' }
})
