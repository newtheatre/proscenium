// COM-06: a list's switch in My account, for the account itself. Harmless to repeat.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setMine } from '../../../mine'
import { mineInput } from '../../../inputs'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: mineInput }, async (event, { input, actor, unit }) => {
  await setMine(unit.view(), actor, { listId: getRouterParam(event, 'listId', { decode: true }) ?? '', on: input.on, locale: input.locale })
  return { on: input.on }
})
