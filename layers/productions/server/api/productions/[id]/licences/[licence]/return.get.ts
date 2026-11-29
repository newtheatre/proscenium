// S4's return panel (PD-26): per performance tickets, figure and royalty, once the last one is over.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { returnPanel } from '../../../../../licence-return'
import { requireLicence } from '../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { record }) => ({ panel: await returnPanel(await requireLicence(getRouterParam(event, 'licence', { decode: true }) ?? '', record!.id)) }))
