// A scan in an inspection session (INV-29): the item with this tag or label, its due for the session's
// kind, and whether the person inspecting meets what the kind needs (N5).
import { z } from 'zod'
import { can, defineRoute, requireAbility } from '#kit'
import { needsFor } from '../../../desk-reading'
import { sessionItem } from '../../../inspection-reading'
import type { SessionItem } from '../../../../shared/inspections'

const query = z.object({ code: z.string().trim().min(1).max(300), kind: z.string().min(1).max(40) }) // not-policy: a label's address with room to spare

export default defineRoute({ ability: 'signed-in', rateLimit: 'default', input: query }, async (_event, { input, actor }) => {
  const { refs, ...found } = await sessionItem(input.code, input.kind)
  const record = ['inventory.item', found.itemId] as const
  await requireAbility(actor, 'inventory.inspection.record', record)
  const needs = [...(await needsFor(actor.accountId ?? null, refs)).values()].map(n => ({ ref: n.ref, label: n.label, met: n.met }))
  const canOverride = (await can(actor, 'inventory.requirement.override', record)).allowed
  return { ...found, needs, canOverride } satisfies SessionItem
})
