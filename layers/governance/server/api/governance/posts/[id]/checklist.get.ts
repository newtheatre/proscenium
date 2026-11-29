// GV-12: a post's handover checklist, for whoever manages handover.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { postChecklist } from '../../../../handover/checklist'

export default defineRoute({
  ability: 'governance.handover.manage',
  rateLimit: 'default',
}, async event => ({ items: await postChecklist(getRouterParam(event, 'id') ?? '') }))
