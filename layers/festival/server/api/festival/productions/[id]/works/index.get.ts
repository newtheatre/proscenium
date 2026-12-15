// C3: a production's works, drafts and withdrawn ones too, with its exhibition's settings (FE-10).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { listWorks } from '../../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['core.production', getRouterParam(event, 'id')], rateLimit: 'default' }, async (_event, { record }) => listWorks(record!.id))
