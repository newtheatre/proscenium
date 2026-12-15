// The image block (part 3, "Content"): a line `::image <file id>` draws a public image uploaded to
// the campaign's slot, described as it was uploaded. Core draws it; this finds the address and words.
import { sql } from 'drizzle-orm'
import { all, nowMs, siteUrl, type UnitView } from '#kit'
import { attachFile, fileUrl } from '#modules/core'
import { IMAGE_LINE, imageIds } from '../shared/content'

export const IMAGE_SLOT = 'communications.campaign-image'

export interface BodyImages {
  /** The body with each image line as core's `{{ image name }}`, a paragraph of its own; a line naming no usable image is left out. */
  text: string
  images: Record<string, { url: string, alt: string }>
  /** Whether a line named an image that is not one of the campaign's, ready and described. */
  missing: boolean
}

/** The campaign's own images the body names: ready, attached and described. */
async function usable(campaignId: string, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const rows = await all<{ id: string, alt_text: string | null }>(`SELECT id, alt_text FROM core_files WHERE owner_type = 'communications.campaign' AND owner_id = ? AND slot = ?
    AND state = 'ready' AND attached_at IS NOT NULL AND id IN (SELECT value FROM json_each(?))`, campaignId, IMAGE_SLOT, JSON.stringify([...new Set(ids)]))
  return new Map(rows.filter(r => r.alt_text?.trim()).map(r => [r.id, r.alt_text!.trim()]))
}

export async function withImages(body: string, campaignId: string): Promise<BodyImages> {
  const found = await usable(campaignId, imageIds(body))
  const urls = new Map(await Promise.all([...found.keys()].map(async id => [id, await siteUrl(fileUrl(id))] as const)))
  const images: BodyImages['images'] = {}
  let n = 0
  let missing = false
  const text = body.replace(IMAGE_LINE, (_line, id: string) => {
    const alt = found.get(id)
    if (alt === undefined) {
      missing = true
      return ''
    }
    const name = `image${n++}`
    images[name] = { url: urls.get(id)!, alt }
    return `\n\n{{ image ${name} }}\n\n`
  })
  return { text, images, missing }
}

/** S2's "Add an image": an uploaded, described image put to use in the draft; the line to write is answered. */
export async function addImage(unit: UnitView, campaignId: string, fileId: string): Promise<string> {
  unit.add(sql`UPDATE communications_campaigns SET updated_at = ${nowMs()} WHERE id = ${campaignId} AND state = 'draft'`)
    .expect(1, { code: 'communications.campaign.frozen', reason: 'Only a draft can be changed.' })
  await attachFile(unit, fileId, { slot: IMAGE_SLOT, ownerType: 'communications.campaign', ownerId: campaignId })
  unit.audit({ action: 'update', record: ['communications.campaign', campaignId], detail: { image: fileId } })
  return `::image ${fileId}`
}
