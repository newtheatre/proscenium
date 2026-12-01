// P2: a campaign's image, on its page and its card, uploaded through Core's files, checked and described
// first. An archived campaign is no longer public, so its image cannot change.
import { refuse, type UnitView } from '#kit'
import type { Campaign } from './campaigns'
import { removePicture, usePicture, type PictureHolder } from './pictures'

export const IMAGE_SLOT = 'fundraising.campaign-image'
const IMAGE: PictureHolder = { slot: IMAGE_SLOT, ownerType: 'fundraising.campaign', table: 'fundraising_campaigns', column: 'image_file_id' }

const refuseArchived = (c: Campaign) => {
  if (c.state === 'archived') refuse('fundraising.campaign.archived', 'This campaign is archived, so its image cannot change.', { status: 409 }) // not-policy: HTTP status
}

export async function useImage(unit: UnitView, c: Campaign, fileId: string): Promise<void> {
  refuseArchived(c)
  await usePicture(unit, IMAGE, c.id, fileId)
  unit.audit({ action: 'update', record: ['fundraising.campaign', c.id], detail: { image: 'set' } })
}

export async function removeImage(unit: UnitView, c: Campaign): Promise<void> {
  refuseArchived(c)
  if (!c.imageFileId) refuse('fundraising.campaign.no-image', 'This campaign has no image.', { status: 409 }) // not-policy: HTTP status
  await removePicture(unit, IMAGE, c.id, c.imageFileId!)
  unit.audit({ action: 'update', record: ['fundraising.campaign', c.id], detail: { image: 'removed' } })
}
