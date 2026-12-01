// The outlets (S13), with what their form offers: the price lists in use, the theatre's spaces,
// the stock locations in use, and the sizes on sale that can be pinned as favourites, with the lists
// each is priced on, and the requirements an outlet may ask of its sellers.
import { all, defineRoute, requirements } from '#kit'
import { listSpaces, placeName } from '#modules/core'
import { catalogue, outlets as listOutlets, priceLists } from '../../../catalogue'
import { offeredForSelling } from '../../../sell-requirement'

export default defineRoute({ ability: 'bar.outlet.manage', rateLimit: 'default' }, async () => {
  const spaces = await listSpaces({ archived: false })
  const { categories } = await catalogue({ activeOnly: true })
  const outlets = await listOutlets()
  return {
    outlets,
    // What a seller may be asked to meet (BAR-23), from the switched-on sources.
    requirementChoices: await requirements.choices(outlets.flatMap(o => o.sellRequirement ? [o.sellRequirement] : []), offeredForSelling),
    lists: (await priceLists()).filter(l => l.active).map(l => ({ id: l.id, name: l.name })),
    spaces: await Promise.all(spaces.map(async s => ({ id: s.id, name: await placeName(s.id) ?? s.name }))),
    locations: await all<{ id: string, name: string }>('SELECT id, name FROM bar_stock_locations WHERE active = 1 ORDER BY lower(name), id'),
    // With the lists each is priced on: a size with no price on the outlet's list is not on its till.
    sizes: categories.flatMap(c => c.products.flatMap(p => p.variants.filter(v => !v.mixerMeasure).map(v => ({ id: v.id, product: p.name, size: v.name, category: c.name, pricedOn: v.prices.filter(x => x.amountMinor !== null).map(x => x.listId) })))),
  }
})
