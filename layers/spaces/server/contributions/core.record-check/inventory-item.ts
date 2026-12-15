// SP-52: on an inventory item's page, whether it is bookable in Spaces, with the way to make it so.
import { wordsFrom } from '#kit'
import { bookableOfOrigin } from '../../origins'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

export default {
  record: 'inventory.item',
  ability: 'spaces.bookable.manage',
  order: 50, // not-policy: place in the item's checklist
  async check(itemId: string) {
    const found = await bookableOfOrigin('inventory.item', itemId)
    return found
      ? { done: true, sentence: say(found.state === 'paused' ? 'spaces.origin.check.paused' : 'spaces.origin.check.bookable'), link: `/admin/modules/spaces/bookables/${found.id}` }
      : { done: false, sentence: say('spaces.origin.check.not-bookable'), link: `/admin/modules/spaces/bookables?origin=inventory.item:${encodeURIComponent(itemId)}` }
  },
}
