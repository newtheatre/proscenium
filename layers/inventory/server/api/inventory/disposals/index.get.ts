// Disposals (S9, INV-38): what waits for approval or for marking done, for those who decide or proposed it.
import { defineRoute, useSetting } from '#kit'
import { openDisposals } from '../../../disposal-reading'
import type { DisposalList } from '../../../../shared/disposals'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  return { disposals: await openDisposals(actor), approveAbove: await useSetting('inventory.disposals.approve-above') as number, currency: await useSetting('core.locale.currency') as string } satisfies DisposalList
})
