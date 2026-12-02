// Setup: done once Gift Aid is switched on, which needs the charity's name and HMRC reference.
import { useSetting } from '#kit'

export default {
  to: '/admin/modules/fundraising?setting=fundraising.gift-aid.enabled',
  required: false,
  order: 50, // not-policy: its place on the checklist
  done: async () => await useSetting('fundraising.gift-aid.enabled') === true,
}
