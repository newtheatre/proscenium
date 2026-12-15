// Purposes in tier order (SP-08), with the theatre's limits a purpose falls back to and the
// starting lists offered while there are none (SP-07).
import { defineRoute, requirements } from '#kit'
import { listPurposes, offeredForRooms, purposeFallbacks } from '../../../setup'
import { STARTING_LISTS, startingPurposes } from '../../../../shared/setup'

export default defineRoute({ ability: 'spaces.purpose.manage', rateLimit: 'default' }, async () => {
  const purposes = await listPurposes()
  const starting = purposes.length ? [] : STARTING_LISTS.map(list => ({ list, purposes: startingPurposes(list).map(p => ({ name: p.name, tier: p.tier, approval: p.approval })) }))
  const fallbacks = await purposeFallbacks()
  return { purposes, starting, fallbacks, requirementChoices: await requirements.choices(purposes.flatMap(p => p.requirements), offeredForRooms) }
})
