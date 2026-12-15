// The forms attached to one record in a slot, for whoever looks after that record: what is
// attached, on what terms, whether its responses may be read here, and the published forms that could be.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { listForms } from '../../../../../forms'
import { attachedTo, mayAttach, modeOf, requireSlot } from '../../../../../slots'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => {
  const slot = await requireSlot(getRouterParam(event, 'slot'))
  const subjectId = getRouterParam(event, 'subject')!
  await mayAttach(actor, slot, subjectId)
  const attached = await Promise.all((await attachedTo(slot.id, subjectId)).map(async a => ({ ...a, canRead: (await can(actor, 'forms.response.read', ['forms.form', a.formId])).allowed })))
  const taken = new Set(attached.map(a => a.formId))
  const forms = (await listForms()).filter(f => f.liveVersionId && f.status !== 'archived' && f.mode === modeOf(slot) && !taken.has(f.id))
  return { slot: { id: slot.id, label: slot.label, limit: slot.limit ?? 1, mode: modeOf(slot) }, attached, forms: forms.map(f => ({ id: f.id, title: f.title, anonymous: f.anonymous })) }
})
