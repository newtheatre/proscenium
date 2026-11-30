// N1: a notice's words, read when core sends it, so the payload carries the campaign's id only. A
// first name is the recipient's, or the fallback the writer gave; nothing else about them is read.
import { first } from '#kit'
import type { NotificationContent } from '#modules/core'
import { withFields } from '../../../shared/content'
import { withImages } from '../../images'

const TEST = 'communications.campaign.test'

export default {
  async resolve({ typeKey, payload, accountId }) {
    const row = await first<{ id: string, subject: string | null, preheader: string | null, body: string | null }>('SELECT id, subject, preheader, body FROM communications_campaigns WHERE id = ?', payload.campaign)
    if (!row?.subject || !row.body) return null
    const name = accountId ? (await first<{ name: string | null }>('SELECT name FROM core_accounts WHERE id = ?', accountId))?.name ?? null : null
    const subject = withFields(row.subject, name, 'subjectName')
    const preheader = withFields(row.preheader ?? '', name, 'preheaderName')
    const drawn = await withImages(row.body, row.id)
    const body = withFields(drawn.text, name)
    return {
      // A test says so where it is seen first (COM-13).
      subject: typeKey === TEST ? `Test: ${subject.text}` : subject.text,
      preheader: preheader.text || undefined,
      body: body.text,
      values: { ...subject.values, ...preheader.values, ...body.values },
      images: drawn.images,
    }
  },
} satisfies NotificationContent
