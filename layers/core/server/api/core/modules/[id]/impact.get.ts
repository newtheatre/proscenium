// What switching a module off would take away from people, for the confirmation (MEM-46): how many
// would lose the members' area, counting the modules that go off with it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, useSetting } from '#kit'
import { goingOffWith } from '#kit/modules-store'
import { standingLostWith } from '../../../../identity/standings'

export default defineRoute({
  ability: 'core.modules.manage',
  record: event => ['core.module', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const off = await goingOffWith(record!.id)
  const lost = (await useSetting('core.members-area.enabled')) ? await standingLostWith(off) : null
  return { losesMembersArea: lost?.count ?? null, complete: lost?.complete ?? true }
})
