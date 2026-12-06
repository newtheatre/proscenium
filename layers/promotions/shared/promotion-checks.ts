// What a promotion may hold, for the route's input and the page's form alike, so the two cannot
// disagree. Messages are catalogue keys: the server sends them as they are, the form passes `say`.
import { z } from 'zod'

type Say = (key: string) => string
const asKey: Say = key => key

/** The bounds a promotion's fields keep to (not policy: sizes a form or a till can hold). */
export const PROMOTION_LIMITS = {
  name: 80, // not-policy: as long as a name a person may type
  label: 60, // not-policy: fits beside a price
  codeShortest: 3, // not-policy: a code someone can type
  codeLongest: 32, // not-policy: a code someone can type
  group: 50, // not-policy: a group no till rings up
  quantity: 50, // not-policy: more than any sale holds of one thing
  uses: 1_000_000, // not-policy: a sanity bound
  perSale: 500, // not-policy: the desk cap's own ceiling
  perPerson: 1000, // not-policy: a sanity bound
  note: 200, // not-policy: one line about who it is for
} as const

export const CODE_PATTERN = /^[A-Za-z0-9 _-]+$/
/** A code as stored: spaces dropped and upper-case, so "spring 25" and "SPRING25" are one code. */
export const normaliseCode = (typed: string) => typed.replace(/\s+/g, '').toUpperCase()

/** One typed code: letters, numbers, hyphens and underscores, long enough once its spaces go. */
export const promotionCodeText = (say: Say = asKey) => z.string().trim().max(PROMOTION_LIMITS.codeLongest)
  .regex(CODE_PATTERN, say('promotions.field.code-invalid'))
  .refine(c => !CODE_PATTERN.test(c) || normaliseCode(c).length >= PROMOTION_LIMITS.codeShortest, say('promotions.field.code-short'))

const PRICED = ['amount_off', 'set_price', 'basket_amount_off']

interface Checked {
  trigger: string
  effect: string
  codes: { code: string }[]
  batch: { count: number | null } | null
  percent: number | null
  amount: number | null
  multiBuy: 'free' | 'price'
  buyQuantity: number | null
  freeQuantity: number | null
  targets: unknown[]
  validFrom: number | null
  validUntil: number | null
  schedule: { days: string[], from: string, until: string }[]
}
type Problem = [path: (string | number)[], message: string]

function codeProblems(f: Checked, batched: boolean, say: Say): Problem[] {
  if (f.trigger !== 'code') return []
  const typed = f.codes.filter(c => c.code.trim())
  const out: Problem[] = []
  if (!typed.length && !batched && !f.batch) out.push([['codes'], say('promotions.field.codes-needed')])
  if (f.batch && !f.batch.count) out.push([['count'], say('promotions.batch.count-needed')])
  for (const c of typed) {
    const checked = promotionCodeText(say).safeParse(c.code)
    if (!checked.success) out.push([['codes'], checked.error.issues[0]!.message])
  }
  return out
}
function effectProblems(f: Checked, say: Say): Problem[] {
  const out: Problem[] = []
  if (f.effect === 'percent_off' && !f.percent) out.push([['value'], say('promotions.field.value-needed')])
  if (PRICED.includes(f.effect) && f.amount === null) out.push([['value'], say('promotions.field.value-needed')])
  if (f.effect !== 'multi_buy') return out
  if (!f.buyQuantity || f.buyQuantity < 2) out.push([['buyQuantity'], say('promotions.field.buy-needed')])
  if (f.multiBuy === 'free' && (!f.freeQuantity || (f.buyQuantity && f.freeQuantity >= f.buyQuantity))) out.push([['freeQuantity'], say('promotions.field.free-fewer')])
  if (f.multiBuy === 'price' && !f.amount) out.push([['value'], say('promotions.field.value-needed')])
  return out
}
function whenProblems(f: Checked, say: Say): Problem[] {
  const out: Problem[] = []
  if (f.validFrom && f.validUntil && f.validUntil <= f.validFrom) out.push([['validUntil'], say('promotions.field.until-after')])
  f.schedule.forEach((w, i) => {
    if (!w.days.length) out.push([['schedule', i, 'days'], say('promotions.field.schedule-days-needed')])
    if (!w.from || !w.until) out.push([['schedule', i, 'times'], say('promotions.field.schedule-times-needed')])
  })
  return out
}

/**
 * The promotion page's form, as `:schema`. `batched`: the promotion already has codes in a batch,
 * which is enough without a typed one. The form's own shape (a percentage, a group with some free)
 * differs from the route's body, so the cross-field checks are here, worded as the route words them.
 */
export function promotionFormSchema(options: { batched: boolean, say?: Say }) {
  const say = options.say ?? asKey
  return z.looseObject({
    name: z.string().trim().min(1).max(PROMOTION_LIMITS.name),
    label: z.string().trim().max(PROMOTION_LIMITS.label),
    targets: z.array(z.unknown()).min(1, say('promotions.field.targets-needed')),
    maxUses: z.number().int().min(1).max(PROMOTION_LIMITS.uses).nullish(),
    maxPerSale: z.number().int().min(1).max(PROMOTION_LIMITS.perSale).nullish(),
    maxPerPerson: z.number().int().min(1).max(PROMOTION_LIMITS.perPerson).nullish(),
    note: z.string().trim().max(PROMOTION_LIMITS.note),
  }).superRefine((value, ctx) => {
    const f = value as unknown as Checked
    for (const [path, message] of [...codeProblems(f, options.batched, say), ...effectProblems(f, say), ...whenProblems(f, say)]) {
      ctx.addIssue({ code: 'custom', path, message })
    }
  })
}

/** The problems the form's schema finds, as UForm names them: a name and a message each. */
export function promotionFormProblems(form: unknown, options: { batched: boolean, say?: Say }) {
  const checked = promotionFormSchema(options).safeParse(form)
  return checked.success ? [] : checked.error.issues.map(i => ({ name: i.path.join('.'), message: i.message }))
}
