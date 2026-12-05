// Payments to make (BC-29): approved claims with money owed, not the payer's own, the routes offered,
// and whether Payments is on to record them (ruling 8).
import { defineRoute, useSetting } from '#kit'
import { enabledModules } from '#kit/modules-store'
import { claimsToPay } from '../../../paying'

export default defineRoute({ ability: 'budgets.claim.pay', rateLimit: 'default' }, async (_event, { actor, unit }) => {
  const claims = await claimsToPay(actor)
  unit.audit({ action: 'read', ability: 'budgets.claim.view-all', detail: { toPay: claims.length } })
  return { claims, routes: await useSetting('budgets.claims.routes') as string[], paymentsOn: (await enabledModules()).has('payments') }
})
