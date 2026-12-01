// What an outlet sells, at its prices, for the till's bar panel, with how the age check is asked.
// The till names the list it sells from, and whether the seller may sell from it: a restricted list
// (committee prices) needs bar.sale.use-restricted-price-list at the outlet. It says, too, whether the
// seller meets the outlet's sell requirement, and whether they may discount a line (BAR-17) and by how much.
import { z } from 'zod'
import { can, defineRoute, useSetting } from '#kit'
import { ageStatus } from '#modules/core'
import { ageCheckSettings } from '../../../age-checks'
import { menu, priceLists } from '../../../catalogue'
import { tillStock } from '../../../low-stock'
import { sellerVerdict } from '../../../sell-requirement'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'default',
  input: z.object({ outlet: z.string().min(1).max(64) }), // not-policy: an id's length
}, async (_event, { input, actor }) => {
  const found = await menu(input.outlet)
  const list = (await priceLists()).find(l => l.id === found.priceListId)
  const restricted = !!list?.restricted
  return {
    ...found,
    priceListStandard: !!list?.standard,
    priceListRestricted: restricted,
    priceListAllowed: !restricted || (await can(actor, 'bar.sale.use-restricted-price-list', ['bar.outlet', input.outlet])).allowed,
    ageCheck: await ageCheckSettings(),
    stock: await tillStock(input.outlet),
    // Whether this seller meets the outlet's sell requirement (BAR-23), so the till says so before a sale.
    seller: await sellerVerdict(input.outlet, actor.accountId ?? null),
    // A seller under 18 is reminded that each alcohol sale needs approval (BAR-62, Licensing Act s153).
    sellerUnderEighteen: !!actor.accountId && await ageStatus(actor.accountId) === 'under-18',
    discount: { allowed: (await can(actor, 'bar.sale.discount', ['bar.outlet', input.outlet])).allowed, maxPercent: await useSetting('bar.sales.max-discount-percent') as number },
  }
})
