// One funding award (BC-38) and the claims against it (BC-40), less drafts, which only their claimant sees (BC-39).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireAward } from '../../../../awards'
import { claimsOf } from '../../../../award-claims'

export default defineRoute({
  ability: 'budgets.award.manage',
  record: event => ['budgets.award', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ award: await requireAward(record!.id), claims: (await claimsOf(record!.id)).filter(c => c.state !== 'draft') }))
