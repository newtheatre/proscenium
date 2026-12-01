// C-31's "send me a test": a message's draft, else the words in use, with the editor's sample values.
import type { NotificationContent } from '../../points/notification-content'
import { testWords } from '../../notifications/templates'

export default {
  async resolve({ payload }) {
    const words = await testWords(payload.type ?? '')
    return words && { subject: `Test: ${words.subject}`, body: words.body, values: words.values }
  },
} satisfies NotificationContent
