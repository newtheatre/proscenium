// A pass's set-up (BO-64) as Passes lists it, the form that makes or changes one, and the body that
// form sends. A pass gives one entry at each performance it covers and is not tied to ticket types.
export type PassCovers = 'productions' | 'season' | 'dates'
export type PassChannel = 'all' | 'desk' | 'online'
export type PassHolderRule = 'auto' | 'named' | 'open'

export interface PassTypePrice { id: string, name: string, amountMinor: number, requirementRefs: string[], proofNote: string | null, insteadOf: string[], active: boolean, sold: number }
export interface PassTypeRow { id: string, name: string, description: string | null, covers: PassCovers, seasonId: string | null, coversFrom: number | null, coversUntil: number | null, productionIds: string[], perShow: 'once' | 'any', uses: number | null, holder: PassHolderRule, reserveUnpaid: boolean, bookAhead: boolean, recheck: boolean, channel: PassChannel, onSale: boolean, saleFrom: number | null, saleUntil: number | null, active: boolean, prices: PassTypePrice[], held: number, unpaid: number }
export interface PassTypeListing { rows: PassTypeRow[], productions: { id: string, title: string }[], seasons: { id: string, name: string }[], requirementOptions: { value: string, label: string }[], requirementLabels: Record<string, string>, ticketTypes: { value: string, label: string }[] }

export interface PassPriceForm { id?: string, name: string, amountMinor: number | null, requirementRefs: string[], proofNote: string | null, insteadOf: string[], active: boolean }
export interface PassTypeForm { name: string, description: string, covers: PassCovers, productionIds: string[], seasonId: string | undefined, coversFrom: number | null, coversUntil: number | null, perShow: 'once' | 'any', uses: number | null, holder: PassHolderRule, reserveUnpaid: boolean, bookAhead: boolean, recheck: boolean, channel: PassChannel, onSale: boolean, saleFrom: number | null, saleUntil: number | null, prices: PassPriceForm[] }

export const blankPassPrice = (): PassPriceForm => ({ name: '', amountMinor: null, requirementRefs: [], proofNote: null, insteadOf: [], active: true })
export const blankPassType = (): PassTypeForm => ({
  name: '', description: '', covers: 'productions', productionIds: [], seasonId: undefined, coversFrom: null, coversUntil: null,
  perShow: 'once', uses: null, holder: 'auto', reserveUnpaid: true, bookAhead: true, recheck: false, channel: 'all', onSale: false, saleFrom: null, saleUntil: null,
  prices: [blankPassPrice()],
})

/** The form as it stands for a pass; a retired price is left out, so saving keeps it retired. */
export const passTypeAsForm = (p: PassTypeRow): PassTypeForm => ({
  name: p.name, description: p.description ?? '', covers: p.covers, productionIds: [...p.productionIds], seasonId: p.seasonId ?? undefined, coversFrom: p.coversFrom, coversUntil: p.coversUntil,
  perShow: p.perShow, uses: p.uses, holder: p.holder, reserveUnpaid: p.reserveUnpaid, bookAhead: p.bookAhead, recheck: p.recheck, channel: p.channel, onSale: p.onSale, saleFrom: p.saleFrom, saleUntil: p.saleUntil,
  prices: p.prices.filter(price => price.active).map(price => ({ id: price.id, name: price.name, amountMinor: price.amountMinor, requirementRefs: [...price.requirementRefs], proofNote: price.proofNote, insteadOf: [...price.insteadOf], active: true })),
})

export const passTypeBody = (f: PassTypeForm) => ({
  name: f.name.trim(), description: f.description.trim() || null, covers: f.covers,
  productionIds: f.covers === 'productions' ? f.productionIds : [], seasonId: f.covers === 'season' ? f.seasonId ?? null : null,
  coversFrom: f.coversFrom, coversUntil: f.coversUntil, perShow: f.perShow, uses: f.uses ?? null,
  holder: f.holder, reserveUnpaid: f.reserveUnpaid, bookAhead: f.bookAhead, recheck: f.recheck, channel: f.channel, onSale: f.onSale, saleFrom: f.saleFrom, saleUntil: f.saleUntil,
  prices: f.prices.map(p => ({ ...(p.id ? { id: p.id } : {}), name: p.name.trim(), amountMinor: p.amountMinor ?? 0, requirementRefs: p.requirementRefs, proofNote: p.proofNote, insteadOf: p.insteadOf, active: p.active })),
})

/** Whether a pass has one of its rarely changed choices away from the usual. */
export const passTypeUnusual = (f: PassTypeForm) => f.holder !== 'auto' || !f.reserveUnpaid || !f.bookAhead || f.recheck || f.channel !== 'all' || f.uses !== null || f.saleFrom !== null || f.saleUntil !== null || (f.covers !== 'dates' && (f.coversFrom !== null || f.coversUntil !== null))

export function passTypeErrors(f: PassTypeForm) {
  const errors = needs({ name: f.name.trim() })
  if (f.covers === 'productions' && !f.productionIds.length) errors.push({ name: 'productionIds', message: translate('box-office.passes.field.productions-placeholder') })
  if (f.covers === 'season' && !f.seasonId) errors.push({ name: 'seasonId', message: translate('box-office.passes.field.season-placeholder') })
  if (f.covers === 'dates') errors.push(...needs({ coversFrom: f.coversFrom, coversUntil: f.coversUntil }))
  f.prices.forEach((p, i) => {
    if (!p.name.trim()) errors.push({ name: `prices.${i}.name`, message: translate('box-office.passes.field.price-name-needed') })
    if (p.amountMinor === null) errors.push({ name: `prices.${i}.amountMinor`, message: translate('box-office.passes.field.price-amount-needed') })
  })
  return errors
}
