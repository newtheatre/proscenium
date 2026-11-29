// GV-12: the whole checklist saved at once; lines left out are archived, not deleted.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { checklistInput, saveChecklist } from '../../../../handover/checklist'
import { requirePost } from '../../../../posts'

export default defineRoute({
  ability: 'governance.handover.manage',
  rateLimit: 'write',
  input: checklistInput,
}, async (event, { input, unit }) => {
  const post = await requirePost(getRouterParam(event, 'id') ?? '')
  saveChecklist(unit.view(), post.id, input)
  return { ok: true }
})
