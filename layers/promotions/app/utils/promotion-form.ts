// A promotion as the server lists it, and as its page's form holds it: the two ways between them, and
// what the form checks before it is sent.

export type PromotionEffect = 'percent_off' | 'amount_off' | 'set_price' | 'multi_buy' | 'basket_amount_off'
export type PromotionTrigger = 'automatic' | 'code' | 'staff'
export type PromotionChannel = 'all' | 'online' | 'till'
/** A window of the week a promotion runs in: ISO weekdays (1 is Monday) and times as HH:MM. */
export interface PromotionWindow { days: number[], from: string, until: string }
export interface PromotionCode { id: string, code: string, maxUses: number | null, used: number, active: boolean, note: string | null }
export interface PromotionTarget { role: 'applies' | 'requires', kind: string, scope: PromotionScope, quantity: number, words: string | null }
export interface Promotion {
  id: string
  name: string
  label: string
  trigger: PromotionTrigger
  effect: PromotionEffect
  value: number
  buyQuantity: number | null
  freeQuantity: number | null
  channel: PromotionChannel
  validFrom: number | null
  validUntil: number | null
  schedule: PromotionWindow[] | null
  minSpendMinor: number | null
  maxUses: number | null
  used: number
  countBy: 'item' | 'sale'
  maxPerSale: number | null
  requirementRefs: string[]
  maxPerPerson: number | null
  combines: boolean
  notWithRequirements: boolean
  needsReason: boolean
  active: boolean
  note: string | null
  codes: PromotionCode[]
  batches: PromotionCodeBatch[]
  targets: PromotionTarget[]
}

/** A window as the form holds it: the checkbox group's days are strings. */
export interface PromotionFormWindow { days: string[], from: string, until: string }
export interface PromotionFormCode { id?: string, code: string, maxUses: number | null }
export interface PromotionForm {
  name: string
  label: string
  trigger: PromotionTrigger
  codes: PromotionFormCode[]
  /** A batch of single-use codes to make with a new code promotion; null for none. */
  batch: PromotionBatchForm | null
  effect: PromotionEffect
  percent: number | null
  amount: number | null
  multiBuy: 'free' | 'price'
  buyQuantity: number | null
  freeQuantity: number | null
  minSpend: number | null
  targets: PromotionFormTarget[]
  requires: PromotionFormTarget[]
  channel: PromotionChannel
  maxUses: number | null
  maxPerSale: number | null
  requirementRefs: string[]
  maxPerPerson: number | null
  countBy: 'item' | 'sale'
  combines: boolean
  notWithRequirements: boolean
  needsReason: boolean
  validFrom: number | null
  validUntil: number | null
  schedule: PromotionFormWindow[]
  note: string
}

export const blankPromotion = (firstKind: string): PromotionForm => ({
  name: '', label: '', trigger: 'code', codes: [{ code: '', maxUses: null }], batch: null, effect: 'percent_off', percent: 10, amount: null, // not-policy: a new promotion's first guess, ten per cent off
  multiBuy: 'free', buyQuantity: 2, freeQuantity: 1, minSpend: null, targets: [{ kind: firstKind, scope: {}, quantity: 1 }], requires: [], channel: 'all', // not-policy: a new multi-buy's first guess, two for one
  maxUses: null, maxPerSale: null, requirementRefs: [], maxPerPerson: null, countBy: 'item', combines: false, notWithRequirements: true, needsReason: false, validFrom: null, validUntil: null, schedule: [], note: '',
})

const targetsOf = (p: Promotion, role: PromotionTarget['role']) => p.targets.filter(x => x.role === role).map(x => ({ kind: x.kind, scope: { ...x.scope }, quantity: x.quantity }))
export const promotionAsForm = (p: Promotion): PromotionForm => ({
  name: p.name, label: p.label, trigger: p.trigger,
  codes: p.codes.filter(c => c.active).map(c => ({ id: c.id, code: c.code, maxUses: c.maxUses })),
  batch: null,
  effect: p.effect, percent: p.effect === 'percent_off' ? p.value / 100 : null, amount: p.effect === 'percent_off' || (p.effect === 'multi_buy' && p.freeQuantity) ? null : p.value,
  multiBuy: p.freeQuantity ? 'free' : 'price', buyQuantity: p.buyQuantity, freeQuantity: p.freeQuantity, minSpend: p.minSpendMinor,
  targets: targetsOf(p, 'applies'), requires: targetsOf(p, 'requires'), channel: p.channel,
  maxUses: p.maxUses, maxPerSale: p.maxPerSale, requirementRefs: [...p.requirementRefs], maxPerPerson: p.maxPerPerson, countBy: p.countBy, combines: p.combines, notWithRequirements: p.notWithRequirements, needsReason: p.needsReason, validFrom: p.validFrom, validUntil: p.validUntil, schedule: (p.schedule ?? []).map(w => ({ from: w.from, until: w.until, days: w.days.map(String) })), note: p.note ?? '',
})

function valueOf(f: PromotionForm) {
  if (f.effect === 'percent_off') return Math.round((f.percent ?? 0) * 100)
  if (f.effect === 'multi_buy' && f.multiBuy === 'free') return 0
  return f.amount ?? 0
}
// The codes typed, and a batch to make with them; none for a promotion that no code starts.
function codesBody(f: PromotionForm) {
  if (f.trigger !== 'code') return { codes: [] }
  const codes = f.codes.filter(c => c.code.trim()).map(c => ({ ...(c.id ? { id: c.id } : {}), code: c.code.trim(), maxUses: c.maxUses }))
  return f.batch ? { codes, batch: batchBody(f.batch) } : { codes }
}
export const promotionBody = (f: PromotionForm) => ({
  name: f.name.trim(), label: f.label.trim() || f.name.trim(), trigger: f.trigger, effect: f.effect, value: valueOf(f),
  buyQuantity: f.effect === 'multi_buy' ? f.buyQuantity : null,
  freeQuantity: f.effect === 'multi_buy' && f.multiBuy === 'free' ? f.freeQuantity : null,
  minSpendMinor: f.effect === 'basket_amount_off' ? f.minSpend : null,
  ...codesBody(f),
  targets: [
    ...f.targets.map(x => ({ role: 'applies' as const, kind: x.kind, scope: savedScope(x.scope) })),
    ...f.requires.map(x => ({ role: 'requires' as const, kind: x.kind, scope: savedScope(x.scope), quantity: x.quantity })),
  ],
  channel: f.trigger === 'staff' ? 'till' : f.channel, maxUses: f.maxUses, maxPerSale: f.effect === 'basket_amount_off' ? null : f.maxPerSale, countBy: f.countBy,
  // The till does not know who is buying, so a staff promotion is for anyone.
  requirementRefs: f.trigger === 'staff' ? [] : f.requirementRefs, maxPerPerson: f.trigger === 'staff' ? null : f.maxPerPerson,
  combines: f.combines, notWithRequirements: f.notWithRequirements, needsReason: f.trigger === 'staff' && f.needsReason, validFrom: f.validFrom, validUntil: f.validUntil, schedule: f.schedule.length ? f.schedule.map(w => ({ days: w.days.map(Number).sort((a, b) => a - b), from: w.from, until: w.until })) : null, note: f.note.trim() || null,
})

const stored = (typed: string) => typed.replace(/\s+/g, '').toUpperCase()
// `batched`: a batch of codes, made now or already, is enough on its own.
function codeErrors(f: PromotionForm, batched: boolean) {
  const errors: { name: string, message: string }[] = []
  const typed = f.codes.filter(c => c.code.trim())
  if (!typed.length && !batched) errors.push({ name: 'codes', message: translate('promotions.field.codes-needed') })
  if (f.batch && !f.batch.count) errors.push({ name: 'count', message: translate('promotions.batch.count-needed') })
  for (const c of typed) {
    if (!/^[A-Za-z0-9 _-]+$/.test(c.code)) errors.push({ name: 'codes', message: translate('promotions.field.code-invalid') })
    else if (stored(c.code).length < 3) errors.push({ name: 'codes', message: translate('promotions.field.code-short') }) // not-policy: the server's shortest code
  }
  return errors
}
function effectErrors(f: PromotionForm) {
  const errors: { name: string, message: string }[] = []
  if (f.effect === 'percent_off' && !f.percent) errors.push({ name: 'value', message: translate('promotions.field.value-needed') })
  if (['amount_off', 'set_price', 'basket_amount_off'].includes(f.effect) && f.amount === null) errors.push({ name: 'value', message: translate('promotions.field.value-needed') })
  if (f.effect === 'multi_buy') {
    if (!f.buyQuantity || f.buyQuantity < 2) errors.push({ name: 'buyQuantity', message: translate('promotions.field.buy-needed') })
    if (f.multiBuy === 'free' && (!f.freeQuantity || (f.buyQuantity && f.freeQuantity >= f.buyQuantity))) errors.push({ name: 'freeQuantity', message: translate('promotions.field.free-fewer') })
    if (f.multiBuy === 'price' && !f.amount) errors.push({ name: 'value', message: translate('promotions.field.value-needed') })
  }
  return errors
}
export function promotionErrors(f: PromotionForm, batched: boolean) {
  const errors = needs({ name: f.name.trim() })
  if (f.trigger === 'code') errors.push(...codeErrors(f, batched || !!f.batch))
  errors.push(...effectErrors(f))
  if (!f.targets.length) errors.push({ name: 'targets', message: translate('promotions.field.targets-needed') })
  if (f.validFrom && f.validUntil && f.validUntil <= f.validFrom) errors.push({ name: 'validUntil', message: translate('promotions.field.until-after') })
  f.schedule.forEach((w, i) => {
    if (!w.days.length) errors.push({ name: `schedule.${i}.days`, message: translate('promotions.field.schedule-days-needed') })
    if (!w.from || !w.until) errors.push({ name: `schedule.${i}.times`, message: translate('promotions.field.schedule-times-needed') })
  })
  return errors
}
