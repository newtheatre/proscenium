// The promotion form: its blank state, the way to and from the server's shape, and the schema it checks with.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { needs } from '../../../core/app/utils/needs'
import { blankBatch, batchBody, type PromotionBatchForm } from '../../app/utils/promotion-batches'
import { blankPromotion, promotionAsForm, promotionBody, type Promotion, type PromotionForm } from '../../app/utils/promotion-form'
import { PROMOTION_LIMITS, promotionCodeText, promotionFormProblems } from '../../shared/promotion-checks'
import { ANY_IN_SCOPE, fieldOptions, pickInScope, savedScope, shownFields, type PromotionFormTarget, type PromotionKind } from '../../app/utils/promotion-targets'

vi.stubGlobal('translate', (key: string) => key)
vi.stubGlobal('needs', needs)
vi.stubGlobal('savedScope', savedScope)
vi.stubGlobal('batchBody', batchBody)
afterEach(() => vi.clearAllMocks())

const shows: PromotionKind = {
  kind: 'ticket',
  label: 'Tickets',
  fields: [
    { id: 'production', label: 'Production', options: [{ value: 'p1', label: 'Hamlet' }, { value: 'p2', label: 'Macbeth' }] },
    { id: 'performance', label: 'Performance', parent: 'production', needsParent: true, options: [{ value: 'a', label: 'Monday', parent: 'p1' }, { value: 'b', label: 'Tuesday', parent: 'p2' }, { value: 'c', label: 'Any night' }] },
  ],
}
const target = (scope: Record<string, string> = {}): PromotionFormTarget => ({ kind: 'ticket', scope, quantity: 1 })

describe('batches', () => {
  it('starts at a print run and leaves the prefix out when there is none', () => {
    expect(blankBatch()).toEqual({ count: 100, prefix: '' })
    expect(batchBody({ count: 50, prefix: '  ' })).toEqual({ count: 50 })
    expect(batchBody({ count: 50, prefix: ' FLY ' })).toEqual({ count: 50, prefix: 'FLY' })
    expect(batchBody({ count: null, prefix: '' })).toEqual({ count: 0 })
  })
})

describe('target scopes', () => {
  it('shows a child picker only once its parent is picked', () => {
    expect(shownFields(shows, target()).map(f => f.id)).toEqual(['production'])
    expect(shownFields(shows, target({ production: ANY_IN_SCOPE })).map(f => f.id)).toEqual(['production'])
    expect(shownFields(shows, target({ production: 'p1' })).map(f => f.id)).toEqual(['production', 'performance'])
    expect(shownFields(undefined, target())).toEqual([])
  })

  it('offers any first, and narrows a child to its parent pick', () => {
    const child = shows.fields[1]!
    expect(fieldOptions(target(), child, 'Any').map(o => o.value)).toEqual([ANY_IN_SCOPE, 'a', 'b', 'c'])
    expect(fieldOptions(target({ production: 'p1' }), child, 'Any').map(o => o.value)).toEqual([ANY_IN_SCOPE, 'a', 'c'])
    expect(fieldOptions(target({ production: ANY_IN_SCOPE }), child, 'Any')).toHaveLength(4)
    expect(fieldOptions(target(), shows.fields[0]!, 'Every show')[0]).toEqual({ value: ANY_IN_SCOPE, label: 'Every show' })
  })

  it('clears a child that its parent no longer allows, and keeps one it does', () => {
    const moved = target({ production: 'p1', performance: 'a' })
    pickInScope(shows, moved, shows.fields[0]!, 'p2')
    expect(moved.scope).toEqual({ production: 'p2' })
    const kept = target({ production: 'p1', performance: 'c' })
    pickInScope(shows, kept, shows.fields[0]!, 'p2')
    expect(kept.scope).toEqual({ performance: 'c', production: 'p2' })
    const widened = target({ production: 'p1', performance: 'a' })
    pickInScope(shows, widened, shows.fields[0]!, ANY_IN_SCOPE)
    expect(widened.scope).toEqual({ production: ANY_IN_SCOPE })
    const alone = target()
    pickInScope(undefined, alone, shows.fields[0]!, 'p1')
    expect(alone.scope).toEqual({ production: 'p1' })
  })

  it('saves only what was picked', () => {
    expect(savedScope({ production: 'p1', performance: ANY_IN_SCOPE, empty: '' })).toEqual({ production: 'p1' })
  })
})

const stored: Promotion = {
  id: 'pr1', name: 'Student offer', label: 'Students', trigger: 'code', effect: 'percent_off', value: 1500, buyQuantity: null, freeQuantity: null, channel: 'online',
  validFrom: 1000, validUntil: 2000, schedule: [{ days: [5, 1], from: '18:00', until: '20:00' }], minSpendMinor: null, maxUses: 40, used: 3, countBy: 'item', maxPerSale: 2,
  requirementRefs: ['student'], maxPerPerson: 1, combines: false, notWithRequirements: true, needsReason: false, active: true, note: null,
  codes: [{ id: 'c1', code: 'STUDENT', maxUses: 10, used: 2, active: true, note: null }, { id: 'c2', code: 'OLD', maxUses: null, used: 0, active: false, note: null }],
  batches: [],
  targets: [
    { role: 'applies', kind: 'ticket', scope: { production: 'p1' }, quantity: 1, words: null },
    { role: 'requires', kind: 'bar', scope: {}, quantity: 2, words: null },
  ],
}

describe('promotionAsForm', () => {
  it('turns basis points into per cent, drops retired codes and splits the targets by role', () => {
    const form = promotionAsForm(stored)
    expect(form.percent).toBe(15)
    expect(form.amount).toBeNull()
    expect(form.codes).toEqual([{ id: 'c1', code: 'STUDENT', maxUses: 10 }])
    expect(form.targets).toEqual([{ kind: 'ticket', scope: { production: 'p1' }, quantity: 1 }])
    expect(form.requires).toEqual([{ kind: 'bar', scope: {}, quantity: 2 }])
    expect(form.schedule).toEqual([{ from: '18:00', until: '20:00', days: ['5', '1'] }])
    expect(form.note).toBe('')
    expect(form.requirementRefs).not.toBe(stored.requirementRefs)
  })

  it('reads a multi-buy as free items or a set price', () => {
    const free = promotionAsForm({ ...stored, effect: 'multi_buy', value: 0, buyQuantity: 3, freeQuantity: 1 })
    expect(free).toMatchObject({ multiBuy: 'free', amount: null, percent: null })
    const price = promotionAsForm({ ...stored, effect: 'multi_buy', value: 900, buyQuantity: 3, freeQuantity: null })
    expect(price).toMatchObject({ multiBuy: 'price', amount: 900 })
    expect(promotionAsForm({ ...stored, effect: 'amount_off', value: 250, schedule: null }).schedule).toEqual([])
  })
})

describe('promotionBody', () => {
  const form = (over: Partial<PromotionForm> = {}): PromotionForm => ({ ...blankPromotion('ticket'), name: ' Spring ', ...over })

  it('trims, falls back to the name for a label and converts per cent to basis points', () => {
    const body = promotionBody(form({ codes: [{ code: ' spring ', maxUses: 5 }, { code: '  ', maxUses: null }, { id: 'c9', code: 'KEEP', maxUses: null }] }))
    expect(body).toMatchObject({ name: 'Spring', label: 'Spring', value: 1000, buyQuantity: null, freeQuantity: null, schedule: null, note: null, channel: 'all' })
    expect(body.codes).toEqual([{ code: 'spring', maxUses: 5 }, { id: 'c9', code: 'KEEP', maxUses: null }])
  })

  it('sends a batch with the codes, and no codes for a trigger that needs none', () => {
    const withBatch = promotionBody(form({ batch: { count: 20, prefix: 'FLY' } }))
    expect(withBatch).toMatchObject({ codes: [], batch: { count: 20, prefix: 'FLY' } })
    expect(promotionBody(form({ trigger: 'automatic', codes: [{ code: 'X', maxUses: null }] })).codes).toEqual([])
  })

  it('keeps a staff promotion at the till and for anyone', () => {
    const body = promotionBody(form({ trigger: 'staff', channel: 'online', requirementRefs: ['student'], maxPerPerson: 2, needsReason: true }))
    expect(body).toMatchObject({ channel: 'till', requirementRefs: [], maxPerPerson: null, needsReason: true })
    expect(promotionBody(form({ trigger: 'code', needsReason: true })).needsReason).toBe(false)
  })

  it('reads each effect into its value and optional fields', () => {
    expect(promotionBody(form({ effect: 'multi_buy', multiBuy: 'free', buyQuantity: 3, freeQuantity: 1, amount: 500 }))).toMatchObject({ value: 0, buyQuantity: 3, freeQuantity: 1 })
    expect(promotionBody(form({ effect: 'multi_buy', multiBuy: 'price', buyQuantity: 3, freeQuantity: 1, amount: 500 }))).toMatchObject({ value: 500, freeQuantity: null })
    expect(promotionBody(form({ effect: 'basket_amount_off', amount: 300, minSpend: 2000, maxPerSale: 4 }))).toMatchObject({ value: 300, minSpendMinor: 2000, maxPerSale: null })
    expect(promotionBody(form({ effect: 'set_price', amount: null }))).toMatchObject({ value: 0, minSpendMinor: null })
    expect(promotionBody(form({ percent: null })).value).toBe(0)
  })

  it('saves target scopes without any, sorts schedule days and trims the note', () => {
    const body = promotionBody(form({
      targets: [{ kind: 'ticket', scope: { production: 'p1', performance: ANY_IN_SCOPE }, quantity: 1 }],
      requires: [{ kind: 'bar', scope: {}, quantity: 2 }],
      schedule: [{ days: ['5', '1', '3'], from: '18:00', until: '20:00' }],
      note: ' hello ',
    }))
    expect(body.targets).toEqual([{ role: 'applies', kind: 'ticket', scope: { production: 'p1' } }, { role: 'requires', kind: 'bar', scope: {}, quantity: 2 }])
    expect(body.schedule).toEqual([{ days: [1, 3, 5], from: '18:00', until: '20:00' }])
    expect(body.note).toBe('hello')
  })

  it('round-trips a stored promotion', () => {
    const body = promotionBody(promotionAsForm(stored))
    expect(body).toMatchObject({ name: 'Student offer', value: 1500, schedule: [{ days: [1, 5], from: '18:00', until: '20:00' }], codes: [{ id: 'c1', code: 'STUDENT', maxUses: 10 }] })
  })
})

describe('the form\'s schema', () => {
  const valid = (over: Partial<PromotionForm> = {}): PromotionForm => ({ ...blankPromotion('ticket'), name: 'Offer', codes: [{ code: 'SPRING', maxUses: null }], ...over })
  const problems = (f: PromotionForm, batched = false) => promotionFormProblems(f, { batched })
  const names = (f: PromotionForm, batched = false) => problems(f, batched).map(e => e.name)

  it('accepts a complete form', () => {
    expect(problems(valid())).toEqual([])
  })

  it('asks for a name, and holds the name, label and note to the route\'s lengths', () => {
    expect(names(valid({ name: '  ' }))).toEqual(['name'])
    expect(names(valid({ name: 'x'.repeat(PROMOTION_LIMITS.name + 1) }))).toEqual(['name'])
    expect(names(valid({ label: 'x'.repeat(PROMOTION_LIMITS.label + 1) }))).toEqual(['label'])
    expect(names(valid({ note: 'x'.repeat(PROMOTION_LIMITS.note + 1) }))).toEqual(['note'])
  })

  it('holds the limits to the route\'s bounds', () => {
    expect(names(valid({ maxUses: 0, maxPerSale: PROMOTION_LIMITS.perSale + 1, maxPerPerson: PROMOTION_LIMITS.perPerson + 1 }))).toEqual(['maxUses', 'maxPerSale', 'maxPerPerson'])
    expect(names(valid({ maxUses: 40, maxPerSale: 2, maxPerPerson: 1 }))).toEqual([])
  })

  it('asks for a code unless a batch will make them, and checks each one', () => {
    expect(names(valid({ codes: [] }))).toEqual(['codes'])
    expect(names(valid({ codes: [] }), true)).toEqual([])
    expect(names(valid({ codes: [], batch: { count: 5, prefix: '' } as PromotionBatchForm }))).toEqual([])
    expect(names(valid({ codes: [], batch: { count: null, prefix: '' } }))).toEqual(['count'])
    expect(problems(valid({ codes: [{ code: 'a$b', maxUses: null }] }))).toEqual([{ name: 'codes', message: 'promotions.field.code-invalid' }])
    expect(problems(valid({ codes: [{ code: 'a b', maxUses: null }] }))).toEqual([{ name: 'codes', message: 'promotions.field.code-short' }])
    expect(names(valid({ trigger: 'automatic', codes: [] }))).toEqual([])
  })

  it('checks the value of each effect', () => {
    expect(names(valid({ effect: 'percent_off', percent: null }))).toEqual(['value'])
    expect(names(valid({ effect: 'amount_off', amount: null }))).toEqual(['value'])
    expect(names(valid({ effect: 'set_price', amount: 0 }))).toEqual([])
    expect(names(valid({ effect: 'multi_buy', multiBuy: 'free', buyQuantity: 1, freeQuantity: 1 }))).toEqual(['buyQuantity', 'freeQuantity'])
    expect(names(valid({ effect: 'multi_buy', multiBuy: 'free', buyQuantity: 3, freeQuantity: 1 }))).toEqual([])
    expect(names(valid({ effect: 'multi_buy', multiBuy: 'price', buyQuantity: 3, amount: null }))).toEqual(['value'])
  })

  it('needs a target, an end after the start and a complete schedule, all at once', () => {
    expect(names(valid({ targets: [] }))).toEqual(['targets'])
    expect(names(valid({ validFrom: 10, validUntil: 10 }))).toEqual(['validUntil'])
    expect(names(valid({ validFrom: 10, validUntil: 11 }))).toEqual([])
    expect(names(valid({ schedule: [{ days: [], from: '', until: '20:00' }, { days: ['1'], from: '18:00', until: '20:00' }] }))).toEqual(['schedule.0.days', 'schedule.0.times'])
    expect(names(valid({ name: '', targets: [], effect: 'percent_off', percent: null }))).toEqual(['name', 'targets', 'value'])
  })

  it('words its problems through the catalogue it is given', () => {
    expect(promotionFormProblems(valid({ codes: [] }), { batched: false, say: key => `said: ${key}` })).toEqual([{ name: 'codes', message: 'said: promotions.field.codes-needed' }])
  })
})

describe('a code, as the route and the form both check it', () => {
  it('takes letters, numbers, hyphens and underscores, three at least once spaces go', () => {
    expect(promotionCodeText().safeParse('SPRING_25').success).toBe(true)
    expect(promotionCodeText().safeParse('a$b').error?.issues.map(i => i.message)).toEqual(['promotions.field.code-invalid'])
    expect(promotionCodeText().safeParse('a b').error?.issues.map(i => i.message)).toEqual(['promotions.field.code-short'])
    expect(promotionCodeText().safeParse('x'.repeat(PROMOTION_LIMITS.codeLongest + 1)).success).toBe(false)
  })
})
