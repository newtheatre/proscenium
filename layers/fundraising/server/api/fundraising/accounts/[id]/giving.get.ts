// FR-17: a person's giving, for the Giving tab on their account; declarations only for those who may see them.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { declarationsOf } from '../../../../declaration-records'
import { donationsOf } from '../../../../donations'

export default defineRoute({ ability: 'fundraising.donation.view', rateLimit: 'default' }, async (event, { actor }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  const declarations = (await can(actor, 'fundraising.declaration.view')).allowed ? await declarationsOf(id) : null
  return { gifts: await donationsOf(id), declarations }
})
