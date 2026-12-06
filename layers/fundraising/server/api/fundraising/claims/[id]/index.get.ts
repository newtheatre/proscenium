// C8 Claim: its totals, the schedule's rows as HMRC will see them, and who may move it on.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, useSetting } from '#kit'
import { outsideAccounts } from '#modules/payments'
import { requireClaim } from '../../../../claims'
import { scheduleOf } from '../../../../schedule'
import { buildingChoices } from '../../../../small-donations'

export default defineRoute({ ability: 'fundraising.claim.prepare', record: event => ['fundraising.claim', getRouterParam(event, 'id', { decode: true })], rateLimit: 'default' }, async (_event, { actor, record }) => {
  const claim = await requireClaim(record!.id)
  const canSubmit = (await can(actor, 'fundraising.claim.submit')).allowed
  return {
    claim,
    schedule: await scheduleOf(claim.id),
    hmrcReference: await useSetting('fundraising.gift-aid.hmrc-reference') as string | null,
    canSubmit,
    secondPersonNeeded: !!claim.readyBy && claim.readyBy === actor.accountId,
    accounts: canSubmit && claim.state === 'submitted' ? await outsideAccounts() : [],
    buildings: claim.smallDonations.buildings.length ? await buildingChoices() : [],
  }
})
