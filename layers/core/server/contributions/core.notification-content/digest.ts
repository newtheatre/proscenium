// The words of a digest (C-33): the subject of each message it carries, one to a paragraph, taken
// from its payload's `items` (a JSON list written when the digest was made). Each value is escaped.
import type { NotificationContent } from '../../points/notification-content'

export default {
  async resolve({ payload }) {
    const items = JSON.parse(payload.items ?? '[]') as string[]
    if (!items.length) return null
    const values = Object.fromEntries(items.map((item, i) => [`item${i}`, item]))
    const list = items.map((_, i) => `{{ item${i} }}`).join('\n\n')
    return {
      subject: 'Your round-up from {{ theatre }}',
      preheader: items.length === 1 ? '1 message since your last round-up' : `${items.length} messages since your last round-up`,
      body: `Here is what {{ theatre }} has sent you since your last round-up. Each message is also in your inbox.\n\n---\n\n${list}\n\n---\n\nYou chose to have these once a day or once a week. You can change that in your notification choices.`,
      values,
    }
  },
} satisfies NotificationContent
