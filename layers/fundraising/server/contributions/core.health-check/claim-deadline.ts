// C6: a gift that can be claimed is within the warning of HMRC's four-year deadline.
import { dayInLanguage } from '#kit'
import { nearDeadline } from '../../claim-deadline'

export default {
  async check() {
    const near = await nearDeadline()
    if (!near.count) return { state: 'ok', sentence: 'No gift with Gift Aid is close to its claim deadline.' }
    const gifts = near.count === 1 ? 'One gift with Gift Aid' : `${near.count} gifts with Gift Aid`
    return { state: 'warning', sentence: `${gifts} must be claimed by ${await dayInLanguage(near.deadline!)}, or HMRC will not pay it.`, remedy: 'Start a Gift Aid claim that includes them and submit it to Charities Online.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string }> }
