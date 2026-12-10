// Selling (Bar specification, tab 3, "A bar sale" and "One payment for drinks, with or without
// tickets"). The bar takes no money: its panel in Payments' till names what is in the basket, and
// preparing it writes a bar sale awaiting payment in the batch that makes the intent. Payments then
// calls the settlement handler: the sale is paid and its income returned, in Payments' own batch; or
// it is released, and the sale is open again with its lines kept, to pay another way or change.
import { z } from 'zod'
import { all, first, moneyInWords, newId, nowMs, refuse, requireAbility, useContext, useSetting, type UnitView } from '#kit'
import { redeemSale, type DeskContext, type PricedSale, type PricingItem } from '#modules/payments'
import { ageCheckSettings, recordSaleCheck } from './age-checks'
import { priceLists, pricesFor } from './catalogue'
import { choiceGroups, groupsByProduct, pickInput, priceGroups, resolvePicks, type Picked } from './choices'
import { ensureOpening, refuseLastNight } from './openings'
import type { SoldLine, SoldPick } from './stock'
import { ID_TYPES, saleLineChoices, saleLines } from './db/schema'
import { requireSeller } from './sell-requirement'
import { discountCap } from '../shared/discount'

const MAX_LINES = 50 // not-policy: one basket's lines, far beyond a round of drinks
const MAX_QUANTITY = 99 // not-policy: one line's quantity
const MAX_PICKS = 10 // not-policy: picks on one line

export const panelInput = z.object({
  outletId: z.string().min(1).max(64), // not-policy: an id's length
  priceListId: z.string().min(1).max(64).optional(), // not-policy: an id's length
  // Made on the device for one basket; a payment tried again for the same basket reuses its sale.
  clientKey: z.string().min(8).max(64), // not-policy: a device key's length
  lines: z.array(z.object({
    variantId: z.string().min(1).max(64), // not-policy: an id's length
    quantity: z.number().int().min(1).max(MAX_QUANTITY),
    // What was picked on the line (a mixer, a premium gin). Different picks make different lines.
    choices: z.array(pickInput).max(MAX_PICKS).optional(),
    // Taken off the whole line by a seller with bar.sale.discount, with a reason (BAR-17).
    discount: z.object({ amountMinor: z.number().int().min(1), reasonTermId: z.string().min(1).max(64) }).strict().optional(), // not-policy: an id's length
  }).strict()).min(1).max(MAX_LINES),
  expectedTotalMinor: z.number().int().min(0),
  // The seller's answer to the age prompt, when a line needs one. A refusal is recorded on its own.
  ageCheck: z.enum(['not_needed', 'id_checked']).optional(),
  // Which ID was shown, when the seller says.
  idType: z.enum(ID_TYPES).optional(),
}).strict()
export type PanelInput = z.infer<typeof panelInput>

function parse(value: unknown): PanelInput {
  const parsed = panelInput.safeParse(value)
  if (!parsed.success) refuse('bar.panel.bad-input', 'The bar panel was not filled in properly.', { status: 422 })
  return parsed.data!
}

interface Outlet { id: string, name: string, price_list_id: string, kind: string }
type Discount = NonNullable<PanelInput['lines'][number]['discount']>
interface Priced { variantId: string, quantity: number, label: string, unitMinor: number, amountMinor: number, discount: Discount | null, priceId: string, categoryId: string, parentCategoryId: string | null, productId: string, ageRestricted: boolean, choices: Picked[] }

async function outletFor(id: string): Promise<Outlet> {
  const outlet = await first<Outlet>('SELECT id, name, price_list_id, kind FROM bar_outlets WHERE id = ? AND active = 1', id)
  if (!outlet) refuse('bar.outlet.unknown', 'That outlet is not selling.', { status: 409, remedy: 'Choose another outlet.' })
  return outlet!
}

/** Lines with the same size, picks and discount reason are one line, their discounts added together. */
function mergeLines(lines: PanelInput['lines']): Map<string, { variantId: string, quantity: number, choices: PanelInput['lines'][number]['choices'], discount: Discount | null }> {
  const merged = new Map<string, { variantId: string, quantity: number, choices: PanelInput['lines'][number]['choices'], discount: Discount | null }>()
  for (const l of lines) {
    const key = [l.variantId, ...(l.choices ?? []).map(c => `${c.groupId}:${c.key}`).sort(), l.discount?.reasonTermId ?? ''].join('|')
    const at = merged.get(key)
    if (!at) merged.set(key, { variantId: l.variantId, quantity: l.quantity, choices: l.choices, discount: l.discount ? { ...l.discount } : null })
    else {
      at.quantity += l.quantity
      if (at.discount && l.discount) at.discount.amountMinor += l.discount.amountMinor
    }
  }
  return merged
}

/** The basket at today's prices on the chosen list (the outlet's own when none is chosen). A size with no price is refused by name. */
async function priced(input: PanelInput): Promise<{ outlet: Outlet, priceListId: string, lines: Priced[], totalMinor: number }> {
  const outlet = await outletFor(input.outletId)
  const priceListId = input.priceListId ?? outlet.price_list_id
  if (priceListId !== outlet.price_list_id) {
    // Choosing another list is the later story BAR-16; only the outlet's own is sold from for now.
    refuse('bar.price-list.not-here', 'This outlet sells from its own price list.', { status: 409 })
  }
  const merged = mergeLines(input.lines)
  const ids = [...new Set([...merged.values()].map(m => m.variantId))]
  const named = await all<{ id: string, variant: string, product: string, product_id: string, category_id: string, parent_category_id: string | null, age_restricted: number, sizes: number }>(
    `SELECT v.id, v.name AS variant, p.name AS product, p.id AS product_id, p.category_id, c.parent_id AS parent_category_id, (CASE WHEN p.age_from_category = 1 THEN c.age_restricted ELSE p.age_restricted END) AS age_restricted,
            (SELECT count(*) FROM bar_variants w WHERE w.product_id = p.id AND w.active = 1 AND w.mixer_measure = 0) AS sizes
       FROM bar_variants v JOIN bar_products p ON p.id = v.product_id JOIN bar_categories c ON c.id = p.category_id
      WHERE v.id IN (SELECT value FROM json_each(?)) AND v.active = 1 AND v.mixer_measure = 0 AND p.active = 1 AND c.active = 1`,
    JSON.stringify(ids),
  )
  const byId = new Map(named.map(n => [n.id, n]))
  const attached = await groupsByProduct([...new Set(named.map(n => n.product_id))])
  const anyChoices = [...merged.values()].some(m => m.choices?.length) || [...attached.values()].some(g => g.length)
  const groups = new Map<string, Awaited<ReturnType<typeof choiceGroups>>[number]>()
  if (anyChoices) {
    const all = await choiceGroups({ activeOnly: true })
    const mixerIds = all.filter(g => g.source === 'mixers').flatMap(g => g.options.map(o => o.key))
    const mixerPrices = mixerIds.length ? await pricesFor(mixerIds, priceListId) : new Map()
    for (const g of priceGroups(all, v => mixerPrices.get(v)?.amountMinor ?? null)) groups.set(g.id, g)
  }
  const prices = await pricesFor(ids, priceListId)
  const lines = [...merged.values()].map((m): Priced => {
    const n = byId.get(m.variantId)
    if (!n) refuse('bar.variant.not-on-sale', 'Something in the basket is no longer on sale.', { status: 409, remedy: 'Take it out and add it again.' })
    const sized = n!.sizes === 1 && n!.variant === 'Each' ? n!.product : `${n!.product}, ${n!.variant}`
    const price = prices.get(m.variantId)
    if (!price) refuse('bar.variant.no-price', `${sized} has no price on this list.`, { status: 409, remedy: 'Take it out, or ask for a price to be set.' })
    const choices = resolvePicks(sized, attached.get(n!.product_id) ?? [], groups, m.choices ?? [])
    const unitMinor = price!.amountMinor + choices.reduce((s, c) => s + c.deltaMinor, 0)
    const label = choices.length ? `${sized} · ${choices.map(c => c.label).join(', ')}` : sized
    if (m.discount && m.discount.amountMinor > unitMinor * m.quantity)
      refuse('bar.discount.over-limit', `The discount on ${label} is more than the line.`, { status: 409, remedy: 'Take less off the line.' })
    return {
      variantId: m.variantId, quantity: m.quantity, label, unitMinor, amountMinor: unitMinor * m.quantity - (m.discount?.amountMinor ?? 0), discount: m.discount, priceId: price!.priceId, categoryId: n!.category_id, parentCategoryId: n!.parent_category_id, productId: n!.product_id,
      // The line needs the age check when the product does, or anything picked on it does.
      ageRestricted: !!n!.age_restricted || choices.some(c => c.ageRestricted),
      choices,
    }
  })
  return { outlet, priceListId, lines, totalMinor: lines.reduce((s, l) => s + l.amountMinor, 0) }
}

/** What comes off each line of the sale as the till priced it with its other panels (payments.pricing), in the lines' order. */
const discountsOf = (lines: readonly Priced[], sale: PricedSale | undefined): number[] => {
  const byKey = new Map((sale?.items ?? []).map(i => [i.key, i.discountMinor]))
  return lines.map((l, i) => Math.min(byKey.get(String(i)) ?? 0, l.amountMinor))
}

/**
 * The basket's lines as items for the till to price with the rest of the sale, one per line at its
 * unit price, with what a promotion may be narrowed by (contributions/promotions.target/item.ts).
 * A list other than Standard is already a lower price for who the customer is. Reads only.
 */
export async function deskItems(context: Pick<DeskContext, 'input'>): Promise<PricingItem[]> {
  const input = parse(context.input)
  const { outlet, priceListId, lines } = await priced(input)
  const reduced = !(await priceLists()).find(l => l.id === priceListId)?.standard
  return lines.map((l, i) => ({
    key: String(i), kind: ITEM_KIND, listMinor: l.unitMinor, quantity: l.quantity, reduced,
    facts: { categoryId: l.categoryId, parentCategoryId: l.parentCategoryId, productId: l.productId, variantId: l.variantId, outletId: outlet.id },
  }))
}

/** The panel's lines, for the till to show, less any saving the till priced on them. Reads only. */
export async function deskSummary(context: Pick<DeskContext, 'input' | 'priced'>): Promise<{ lines: { label: string, amountMinor: number, quantity: number, item: string }[], amountMinor: number }> {
  const { lines } = await priced(parse(context.input))
  const discounts = discountsOf(lines, context.priced)
  const shown = lines.map((l, i) => ({ label: l.quantity > 1 ? `${l.quantity} × ${l.label}` : l.label, amountMinor: l.amountMinor - discounts[i]!, quantity: l.quantity, item: l.label }))
  return { lines: shown, amountMinor: shown.reduce((s, l) => s + l.amountMinor, 0) }
}

/** Promotions' name for the bar's products (contributions/promotions.target/item.ts). */
const ITEM_KIND = 'bar.item'

const SALE_GONE = { code: 'bar.sale.not-open', reason: 'This bar sale is already being paid for, or has finished.', remedy: 'Start a new sale.' }

/** A basket written as a sale in the batch: what the charge to a tab, or the payment, then moves on. */
export interface WrittenBasket {
  saleId: string
  openingId: string
  outletId: string
  totalMinor: number
  /** The first line that needs the age check, when the check is asked and answered. */
  checked: { variantId: string, outcome: 'not_needed' | 'id_checked' | 'self_attested', idType: string | null } | null
  /** Whether any line needs the age check, asked or not. */
  restricted: boolean
  lines: SoldLine[]
  picks: SoldPick[]
}

// Where the sale was made: self-served, at the box office desk's outlet, or at a bar or kiosk till.
const channelOf = (outlet: Outlet, self: boolean) => self ? 'self' : outlet.kind === 'desk' ? 'desk' : 'till'

/**
 * Writes the basket as an open bar sale with its lines: the outlet's opening first if it is not
 * trading, then the sale (or the same sale again, after a payment that did not complete). Checks the
 * seller, the list, the total the seller saw and the age answer. The caller moves it on.
 */
export async function writeBasket(unit: UnitView, value: unknown, how: { priced?: PricedSale, self?: boolean, attested?: boolean, expect?: 'free' | 'any' } = {}): Promise<WrittenBasket> {
  const input = parse(value)
  const { actor } = useContext()
  // A staff tab's holder serving themselves (BAR-27) is a customer, not a seller, and answers for their own age.
  const self = !!how.self
  if (self) await requireAbility(actor, 'bar.tab.hold')
  else await requireAbility(actor, 'bar.sale.sell', ['bar.outlet', input.outletId])
  if (!self) await requireSeller(input.outletId, actor)
  const answer = self ? (how.attested ? 'self_attested' as const : undefined) : input.ageCheck
  const { outlet, priceListId, lines, totalMinor: listMinor } = await priced(input)
  // A restricted list (committee prices) is sold from only by someone allowed to.
  const list = (await priceLists()).find(l => l.id === priceListId)
  if (list?.restricted) await requireAbility(actor, 'bar.sale.use-restricted-price-list', ['bar.outlet', input.outletId])
  // The panel knows its lines at their prices; what the till took off them is the till's to show.
  if (listMinor !== input.expectedTotalMinor)
    refuse('bar.sale.total-changed', `The total is ${await moneyInWords(listMinor)} now, not ${await moneyInWords(input.expectedTotalMinor)}.`, { status: 409, remedy: 'Check the basket and take payment again.' })
  const given = await newDiscounts(lines, input.clientKey)
  if (given.length) await checkDiscounts(given, input.outletId, self)
  const discounts = discountsOf(lines, how.priced)
  const totalMinor = listMinor - discounts.reduce((s, d) => s + d, 0)
  // A basket that costs nothing is completed without a payment (BAR-20); one that costs something is
  // paid for. A parked one may be either, and its age check is answered when it is recalled.
  if (how.expect === 'free' && totalMinor > 0) refuse('bar.sale.not-free', 'This basket costs something, so it is paid for.', { status: 409, remedy: 'Take payment for it.' })
  if (!how.expect && totalMinor <= 0) refuse('bar.sale.zero', 'There is nothing to pay for in the bar basket.', { status: 422, remedy: 'Complete it with nothing to pay.' })
  const restricted = lines.find(l => l.ageRestricted)
  const checks = await ageCheckSettings()
  if (restricted && checks.enabled && !answer && how.expect !== 'any')
    refuse('bar.age-check.unanswered', `${restricted.label} needs an age check.`, { status: 409, remedy: 'Answer the age check, or refuse the sale.' })
  // A customer refused from this basket is not served age-restricted drinks from it afterwards.
  if (restricted && await first('SELECT 1 FROM bar_age_checks WHERE basket_key = ? AND outcome = \'refused\'', input.clientKey))
    refuse('bar.age-check.refused-basket', `${restricted.label} cannot be sold: this customer was refused.`, { status: 409, remedy: 'Take the age-restricted drinks off, or start a new customer.' })

  const at = nowMs()
  const existing = await first<{ id: string, state: string, opening_id: string, parked: number, operating_day: string }>(
    'SELECT s.id, s.state, s.opening_id, s.parked_at IS NOT NULL AS parked, o.operating_day FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id WHERE s.client_key = ?', input.clientKey)
  let saleId: string
  let openingId: string
  if (existing) {
    if (existing.state !== 'open') refuse(SALE_GONE.code, SALE_GONE.reason, { status: 409, remedy: SALE_GONE.remedy })
    if (existing.parked) refuse('bar.sale.parked', 'This bar sale is parked.', { status: 409, remedy: 'Recall it from the parked sales first.' })
    await refuseLastNight(existing.operating_day, at)
    saleId = existing.id
    openingId = existing.opening_id
    unit.add({ sql: 'DELETE FROM bar_sale_line_choices WHERE sale_line_id IN (SELECT id FROM bar_sale_lines WHERE sale_id = ?)', params: [saleId] })
    unit.add({ sql: 'DELETE FROM bar_sale_lines WHERE sale_id = ?', params: [saleId] })
  }
  else {
    saleId = newId('bsal')
    // The outlet starts trading with its first sale (tab 3, "An opening": at the desk, and here at any outlet).
    openingId = await ensureOpening(unit, outlet.id, { by: actor.accountId ?? null, at, whenHeld: self ? 'self' : 'refuse' })
    unit.add({
      sql: `INSERT INTO bar_sales (id, reference, opening_id, price_list_id, state, total_minor, currency, channel, sold_by, client_key, created_at, updated_at)
            SELECT ?, ?, o.id, ?, 'open', 0, ?, ?, ?, ?, ?, ? FROM bar_openings o WHERE o.outlet_id = ? AND o.state = 'open'`,
      params: [saleId, await reference(), priceListId, await useSetting('core.locale.currency') as string, channelOf(outlet, self), actor.accountId, input.clientKey, at, at, outlet.id],
    }).expect(1, SALE_GONE)
  }
  // The line ids are made here so each saving can name its line before the lines are written.
  const ids = lines.map(() => newId('bsln'))
  const refs: Record<string, string> = {}
  discounts.forEach((d, i) => {
    if (d > 0) refs[String(i)] = ids[i]!
  })
  const kept = how.priced ? await redeemSale(unit, how.priced, { kind: ITEM_KIND, saleRef: saleId, refs }) : {}
  const lineIds = unit.insertSet(saleLines, lines.map((l, i) => ({ id: ids[i]!, saleId, variantId: l.variantId, priceId: l.priceId, quantity: l.quantity, unitMinor: l.unitMinor, discountMinor: (l.discount?.amountMinor ?? 0) + discounts[i]!, amountMinor: l.amountMinor - discounts[i]!, discountReasonTerm: l.discount?.reasonTermId ?? null, promotionRedemptionId: kept[String(i)] ?? null })))
  const picks = lines.flatMap((l, i) => l.choices.map(c => ({ id: newId('bslc'), saleLineId: lineIds[i]!, groupId: c.groupId, optionId: c.optionId, mixerVariantId: c.mixerVariantId, label: c.label, deltaMinor: c.deltaMinor })))
  if (picks.length) unit.insertSet(saleLineChoices, picks)
  return {
    saleId, openingId, outletId: outlet.id, totalMinor,
    restricted: !!restricted,
    checked: restricted && checks.enabled ? { variantId: restricted.variantId, outcome: answer!, idType: answer === 'id_checked' ? input.idType ?? null : null } : null,
    lines: lines.map((l, i) => ({ id: lineIds[i]!, variant_id: l.variantId, quantity: l.quantity })),
    picks: picks.map(p => ({ id: p.id, sale_line_id: p.saleLineId, group_id: p.groupId, option_id: p.optionId, mixer_variant_id: p.mixerVariantId })),
  }
}

/** Lines whose discount is not already on the sale: a recalled sale is paid by whoever recalls it. */
async function newDiscounts(lines: readonly Priced[], clientKey: string): Promise<Priced[]> {
  const asked = lines.filter(l => l.discount)
  if (!asked.length) return []
  const kept = await all<{ variant_id: string, discount_minor: number, discount_reason_term: string }>(
    'SELECT variant_id, discount_minor, discount_reason_term FROM bar_sale_lines WHERE sale_id = (SELECT id FROM bar_sales WHERE client_key = ?) AND discount_reason_term IS NOT NULL',
    clientKey,
  )
  return asked.filter(l => !kept.some(k => k.variant_id === l.variantId && k.discount_reason_term === l.discount!.reasonTermId && l.discount!.amountMinor <= k.discount_minor))
}

/** A seller's discounts (BAR-17): the ability on the outlet, a current reason, and within the setting's share of each line. */
async function checkDiscounts(lines: readonly Priced[], outletId: string, self: boolean): Promise<void> {
  if (self) refuse('bar.discount.self', 'A bar tab\'s holder cannot discount their own drinks.', { status: 403 })
  await requireAbility(useContext().actor, 'bar.sale.discount', ['bar.outlet', outletId])
  const percent = await useSetting('bar.sales.max-discount-percent') as number
  if (percent <= 0) refuse('bar.discount.off', 'Discounts on bar lines are switched off.', { status: 409, remedy: 'Sell it at its price.' })
  const reasons = [...new Set(lines.flatMap(l => (l.discount ? [l.discount.reasonTermId] : [])))]
  const known = await all<{ id: string }>('SELECT id FROM core_terms WHERE id IN (SELECT value FROM json_each(?)) AND vocabulary_key = \'bar.discount-reason\' AND retired_at IS NULL', JSON.stringify(reasons))
  if (known.length !== reasons.length) refuse('bar.discount.reason-unknown', 'That is not a reason for a discount.', { status: 422, remedy: 'Choose a reason from the list.' })
  for (const l of lines) {
    if (l.discount && l.discount.amountMinor > discountCap(l.unitMinor * l.quantity, percent))
      refuse('bar.discount.over-limit', `The discount on ${l.label} is more than ${percent}% of the line.`, { status: 409, remedy: 'Take less off the line.' })
  }
}

/** Once per sale: a payment tried again for the same basket does not log a second check. */
export function recordChecked(unit: UnitView, basket: WrittenBasket, by: string | null, at: number): void {
  if (basket.checked) recordSaleCheck(unit, basket.saleId, basket.checked.outcome, basket.checked.variantId, by, at, basket.checked.idType)
}

/** The basket written as a bar sale awaiting payment, in the batch that makes the intent. */
export async function deskPrepare(unit: UnitView, context: DeskContext): Promise<{ owner: { module: string, record: string }, amountMinor: number }> {
  const basket = await writeBasket(unit, context.input, { priced: context.priced })
  const at = nowMs()
  unit.add({
    sql: "UPDATE bar_sales SET state = 'awaiting_payment', updated_at = ? WHERE id = ? AND state = 'open' AND total_minor = ?",
    params: [at, basket.saleId, basket.totalMinor],
  }).expect(1, SALE_GONE)
  recordChecked(unit, basket, useContext().actor.accountId ?? null, at)
  unit.audit({ action: 'create', record: ['bar.sale', basket.saleId], detail: { outletId: basket.outletId, totalMinor: basket.totalMinor } })
  return { owner: { module: 'bar', record: basket.saleId }, amountMinor: basket.totalMinor }
}

/** Puts the till's payment on the sale, so settling and releasing know it. */
export function deskAttach(unit: UnitView, saleId: string, intentId: string): void {
  unit.add({ sql: "UPDATE bar_sales SET intent_id = ?, updated_at = ? WHERE id = ? AND state = 'awaiting_payment'", params: [intentId, nowMs(), saleId] })
    .expect(1, SALE_GONE)
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // not-policy: letters that cannot be misread aloud
const REFERENCE_LENGTH = 5 // not-policy: short enough to read out, with room for millions

/** A short code a person can read out, starting with the theatre's prefix: "B-7K2QX". */
async function reference(): Promise<string> {
  const prefix = await useSetting('bar.sales.reference-prefix') as string
  const bytes = crypto.getRandomValues(new Uint8Array(REFERENCE_LENGTH))
  return `${prefix}-${[...bytes].map(b => ALPHABET[b % ALPHABET.length]).join('')}`
}
