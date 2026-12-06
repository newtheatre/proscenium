// Screens 7 and 8: the plan's offered slots, the board's spaces and core's run presets to start one from,
// with the board's version for an edit and whether forms is on to hold the call.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, isEnabled } from '#kit'
import { listRunPresets, theatreRunPreset } from '#modules/core'
import { boardSpaces } from '../../../../board'
import { requirePlan } from '../../../../plans'
import { slotsOf } from '../../../../slots'

export default defineRoute({
  ability: 'programme-planning.plan.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({}),
}, async (_event, { record }) => {
  const plan = await requirePlan(record!.id)
  const presets = (await listRunPresets()).map(p => ({ id: p.id, name: p.name, slots: p.slots }))
  return { version: plan.version, from: plan.boardFrom, to: plan.boardTo, slots: await slotsOf(plan.id), spaces: await boardSpaces(), presets, usualPreset: await theatreRunPreset(), forms: await isEnabled('forms') }
})
