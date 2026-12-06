// Screen 8: an offered slot changed.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../../plans'
import { changeSlot, slotChange } from '../../../../../slots'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: slotChange,
}, async (event, { input, record, unit }) => {
  await changeSlot(unit, await requirePlan(record!.id), getRouterParam(event, 'slot', { decode: true }), input)
  return { changed: true }
})
