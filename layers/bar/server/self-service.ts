// "My bar tab" (S18; BAR-27): a staff tab's holder, on their own phone, sees what they owe and adds what
// they take at a self-service outlet. One batch writes a sale already on the tab, marked self-served
// with the holder as seller, and moves stock; no till, seller or payment. The tab opens on the first one.
import { z } from 'zod'
import { all, can, first, refuse, requireAbility, useContext, useSetting, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { ageStatus } from '#modules/core'
import { menu, priceLists, type Menu } from './catalogue'
import { writeBasket } from './selling'
import { receiptHistory } from './tab-history'
import { putOnTab, refuseFull, requireTabs, staffTabOf, type TabState } from './tabs'

const id = z.string().min(1).max(64) // not-policy: an id's length

/** A self-served charge: the basket as the till's panel sends it, and the holder's own word on their age. */
export const selfChargeInput = z.object({ basket: z.record(z.string(), z.unknown()), attested: z.boolean().optional() }).strict()
export const selfMenuInput = z.object({ outlet: id, list: id.optional() }).strict()

const NOT_SELF = { code: 'bar.tab.not-self-service', reason: 'That outlet does not take self-service.', remedy: 'Choose another outlet, or ask at the bar.' }

/** The outlets where holders serve themselves. */
export const selfOutlets = () => all<{ id: string, name: string }>("SELECT id, name FROM bar_outlets WHERE active = 1 AND self_service = 1 AND kind <> 'desk' ORDER BY lower(name), id")

async function selfOutlet(outletId: string): Promise<void> {
  if (!(await selfOutlets()).some(o => o.id === outletId)) refuse(NOT_SELF.code, NOT_SELF.reason, { status: 409, remedy: NOT_SELF.remedy })
}

/** The holder's live staff tab, what is on it, where they may serve themselves, and tabs paid with a receipt. */
export async function myTab(actor: Actor) {
  const tab = await first<{ id: string, state: string, totalMinor: number, limitMinor: number | null, openedAt: number }>(
    `SELECT id, state, total_minor AS totalMinor, limit_minor AS limitMinor, opened_at AS openedAt FROM bar_tabs
      WHERE kind = 'staff' AND state IN ('open', 'settling') AND holder_account IN (${accountScopeSql('?1')})`,
    actor.accountId!,
  )
  const sales = tab
    ? await all<{ reference: string, at: number, totalMinor: number, state: string, selfServed: number, items: string }>(
        `SELECT s.reference, s.created_at AS at, s.total_minor AS totalMinor, s.state, s.self_served AS selfServed,
                (SELECT group_concat(CASE WHEN l.quantity > 1 THEN l.quantity || ' × ' ELSE '' END || p.name, ', ') FROM bar_sale_lines l
                   JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id WHERE l.sale_id = s.id) AS items
           FROM bar_sales s WHERE (s.tab_id = ?1 OR s.tab_id IN (SELECT id FROM bar_tabs WHERE joined_to = ?1)) AND s.state <> 'void'
          ORDER BY s.created_at DESC, s.id DESC`, // not-policy: numbered parameters
        tab.id,
      )
    : []
  const serves = (await can(actor, 'bar.tab.hold')).allowed
  return { enabled: !!await useSetting('bar.tabs.enabled'), tab, sales, outlets: serves ? await selfOutlets() : [], history: await receiptHistory(actor.accountId!) }
}

/** What a self-service outlet offers the holder, at a list they may use; restricted drinks only if the setting allows and the holder is not under 18 (BAR-61). */
export async function selfMenu(actor: Actor, input: z.infer<typeof selfMenuInput>): Promise<Menu & { lists: { id: string, name: string }[], restricted: boolean, minimumAge: number }> {
  await selfOutlet(input.outlet)
  const lists = await listsFor(actor, input.outlet)
  const chosen = lists.find(l => l.id === input.list) ?? lists[0]
  const found = await menu(input.outlet, chosen?.id)
  const restricted = !!await useSetting('bar.tabs.self-service-restricted') && await ageStatus(actor.accountId!) !== 'under-18'
  const categories = found.categories.map(c => ({ ...c, items: c.items.filter(i => restricted || !i.ageRestricted) })).filter(c => c.items.length)
  return { ...found, categories, lists, restricted, minimumAge: await useSetting('bar.age-check.minimum-age') as number }
}

/** The outlet's own list, after any restricted list the holder may use there (the committee's). */
async function listsFor(actor: Actor, outletId: string): Promise<{ id: string, name: string }[]> {
  const outlet = await first<{ price_list_id: string }>('SELECT price_list_id FROM bar_outlets WHERE id = ?', outletId)
  const all = (await priceLists()).filter(l => l.active)
  const own = all.filter(l => l.id === outlet?.price_list_id)
  const mayRestricted = (await can(actor, 'bar.sale.use-restricted-price-list', ['bar.outlet', outletId])).allowed
  return [...(mayRestricted ? all.filter(l => l.restricted && l.id !== outlet?.price_list_id) : []), ...own].map(l => ({ id: l.id, name: l.name }))
}

/** The holder adds a basket to their own staff tab at a self-service outlet, opening the tab if need be. */
export async function selfCharge(unit: UnitView, input: z.infer<typeof selfChargeInput>): Promise<{ saleId: string, totalMinor: number }> {
  await requireTabs()
  const { actor } = useContext()
  await requireAbility(actor, 'bar.tab.hold')
  const outletId = String(input.basket.outletId ?? '')
  await selfOutlet(outletId)
  if (input.attested && !await useSetting('bar.tabs.self-service-restricted'))
    refuse('bar.tab.self-restricted', 'Drinks that need an age check are not served this way.', { status: 409, remedy: 'Ask at the bar.' })
  const listId = input.basket.priceListId
  if (typeof listId === 'string' && !(await listsFor(actor, outletId)).some(l => l.id === listId))
    refuse('bar.price-list.unknown', 'That price list is not yours to use.', { status: 403 })
  const tabId = await staffTabOf(unit, actor.accountId!, 'checked')
  const tab = await first<TabState>('SELECT id, kind, state, outlet_id, holder_account, total_minor, limit_minor, currency FROM bar_tabs WHERE id = ?', tabId)
  if (tab && tab.state !== 'open') refuse('bar.tab.not-open', 'Your tab is being paid at the bar.', { status: 409, remedy: 'Add to it once the payment has gone through.' })
  if (tab) await refuseFull(tabId)
  const basket = await writeBasket(unit, input.basket, { channel: 'self', attested: input.attested })
  const fresh: TabState = tab ?? { id: tabId, kind: 'staff', state: 'open', outlet_id: null, holder_account: actor.accountId!, total_minor: 0, limit_minor: await useSetting('bar.tabs.staff-limit') as number || null, currency: await useSetting('core.locale.currency') as string }
  return await putOnTab(unit, fresh, basket, true)
}
