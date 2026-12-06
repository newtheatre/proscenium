// Puts a removed file back while its restore period lasts (C-24), for any file slot: the person
// needs the slot's ability on the file's owner, as removing it did.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute, first, refuse, requireAbility, useContext } from '#kit'
import { fileSlot, restoreFile, type FileRow } from '../../../../files/service'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { actor, unit }) => {
  const id = getRouterParam(event, 'id') ?? ''
  const row = await first<Pick<FileRow, 'slot' | 'owner_type' | 'owner_id'>>("SELECT slot, owner_type, owner_id FROM core_files WHERE id = ? AND state = 'deleted'", id)
  const slot = row && await fileSlot(row.slot)
  if (!row || !slot) refuse('core.files.not-found', 'There is no such removed file.', { status: 404 })
  const context = useContext()
  context.allowedBy = await requireAbility(actor, slot.ability as never, row.owner_type === 'site' ? undefined : [row.owner_type, row.owner_id])
  context.ability = slot.ability
  await restoreFile(unit, id, { ownerType: row.owner_type, ownerId: row.owner_id, slots: [row.slot] })
  return { id }
})
