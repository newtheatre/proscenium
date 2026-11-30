// Collections (screen 25, FR-39, FR-53): of the kinds switched on, those still to bank or hand over first.
import { all, can, defineRoute } from '#kit'
import { buildingChoices } from '../../../small-donations'
import { outsideAccounts } from '#modules/payments'
import { collectionsOn, listCollections } from '../../../collections'

export default defineRoute({ ability: 'fundraising.collection.record', rateLimit: 'default' }, async (_event, { actor }) => {
  const on = await collectionsOn()
  return {
    enabled: on.forFunds || on.forCharities,
    ...on,
    collections: await listCollections(on),
    funds: on.forFunds ? await all<{ id: string, name: string }>("SELECT id, name FROM fundraising_funds WHERE state = 'active' ORDER BY is_default DESC, sort, name") : [],
    accounts: on.forFunds ? await outsideAccounts() : [],
    // SD5: where a fund's collection was taken, offered only when the theatre names community buildings.
    buildings: on.forFunds ? await buildingChoices() : [],
    // The first counter cannot check their own count (SD3).
    you: actor.accountId ?? null,
    canCorrect: (await can(actor, 'fundraising.collection.correct')).allowed,
  }
})
