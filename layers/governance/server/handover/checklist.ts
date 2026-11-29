// A post's handover checklist (GV-12): the lines every new pack for the post starts with. Saving
// sends the whole list: lines left out are archived, so packs already open keep their copies.
import { z } from 'zod'
import { all, newId, nowMs } from '#kit'
import type { UnitView } from '#kit'
import { HANDOVER_LIMITS } from '../../shared/governance'
import { checklistItems } from '../db/schema'

export const checklistInput = z.object({
  items: z.array(z.object({ id: z.string().optional(), text: z.string().trim().min(1).max(HANDOVER_LIMITS.item) })).max(HANDOVER_LIMITS.items),
})

export async function postChecklist(postId: string): Promise<{ id: string, text: string }[]> {
  return all<{ id: string, text: string }>('SELECT id, text FROM governance_post_checklist_items WHERE post_id = ? AND archived_at IS NULL ORDER BY sort_order, id', postId)
}

export function saveChecklist(unit: UnitView, postId: string, input: z.infer<typeof checklistInput>): void {
  const at = nowMs()
  const kept = input.items.map((item, sort) => ({ ...item, sort })).filter(i => i.id)
  const set = JSON.stringify(kept.map(i => ({ id: i.id, text: i.text, sort: i.sort })))
  unit.add({
    sql: `UPDATE governance_post_checklist_items SET archived_at = ?3 WHERE post_id = ?1 AND archived_at IS NULL
      AND id NOT IN (SELECT json_extract(value, '$.id') FROM json_each(?2))`,
    params: [postId, set, at],
  })
  unit.add({
    sql: `UPDATE governance_post_checklist_items SET
        text = (SELECT json_extract(value, '$.text') FROM json_each(?2) WHERE json_extract(value, '$.id') = governance_post_checklist_items.id),
        sort_order = (SELECT json_extract(value, '$.sort') FROM json_each(?2) WHERE json_extract(value, '$.id') = governance_post_checklist_items.id)
      WHERE post_id = ?1 AND archived_at IS NULL AND id IN (SELECT json_extract(value, '$.id') FROM json_each(?2))`,
    params: [postId, set],
  })
  const added = input.items.map((item, sort) => ({ ...item, sort })).filter(i => !i.id)
  if (added.length) unit.insertSet(checklistItems, added.map(i => ({ id: newId('gvc'), postId, text: i.text, sort: i.sort })))
  unit.audit({ action: 'update', record: ['governance.post', postId], detail: { checklist: input.items.length } })
}
