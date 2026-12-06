// The promotion form: a promotion into the form and back to what the server takes, what it checks
// before sending, and the pickers that narrow what a promotion applies to.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { needs } from '../../../core/app/utils/needs'
import { batchBody, blankBatch } from '../../app/utils/promotion-batches'
import { blankPromotion, promotionAsForm, promotionBody, promotionErrors, type Promotion, type PromotionForm } from '../../app/utils/promotion-form'
import { ANY_IN_SCOPE, fieldOptions, pickInScope, savedScope, shownFields, type PromotionKind } from '../../app/utils/promotion-targets'

beforeEach(() => {
  vi.stubGlobal('translate', (key: string) => key)
  vi.stubGlobal('needs', needs)
  vi.stubGlobal('savedScope', savedScope)
  vi.stubGlobal('batchBody', batchBody)
})
afterEach(() => vi.unstubAllGlobals())

const saved: Promotion = {
  id: 'p1', name: 'Two for one', label: '', trigger: 'code', effect: 'multi_buy', value: 0, buyQuantity: 2, freeQuantity: 1, channel: 'online',
  validFrom: null, validUntil: null, schedule: [{ days: [5, 1], from: '17:00', until: '19:00' }], minSpendMinor: null, maxUses: 50, used: 3, countBy: 'item', maxPerSale: 2,
  requirementRefs: ['member'], maxPerPerson: 1, combines: false, notWithRequirements: true, needsReason: false, active: true, note: null,
  codes: [{ id: 'c1', code: 'TWOFOR', maxUses: null, used: 3, active: true, note: null }, { id: 'c2', code: 'OLD', maxUses: null, used: 0, active: false, note: null }],
  batches: [],
  targets: [{ role: 'applies', kind: 'bar.product', scope: { category: 'wine' }, quantity: 1, words: null }, { role: 'requires', kind: 'box-office.ticket', scope: {}, quantity: 1, words: null }],
}
const names = (errors: { name: string }[]) => errors.map(e => e.name)

describe('the promotion form', () => {
  it('holds a saved promotion, keeping only the codes still in use', () => {
    const f = promotionAsForm(saved)
    expect(f.codes).toEqual([{ id: 'c1', code: 'TWOFOR', maxUses: null }])
    expect([f.multiBuy, f.amount, f.percent]).toEqual(['free', null, null])
    expect(f.targets).toEqual([{ kind: 'bar.product', scope: { category: 'wine' }, quantity: 1 }])
    expect(f.requires.map(x => x.kind)).toEqual(['box-office.ticket'])
    expect(f.schedule).toEqual([{ from: '17:00', until: '19:00', days: ['5', '1'] }])
    expect(f.note).toBe('')
    const percent = promotionAsForm({ ...saved, effect: 'percent_off', value: 1500, freeQuantity: null, schedule: null, note: 'Spring' })
    expect([percent.percent, percent.amount, percent.multiBuy, percent.schedule, percent.note]).toEqual([15, null, 'price', [], 'Spring'])
    expect(promotionAsForm({ ...saved, effect: 'amount_off', value: 200 }).amount).toBe(200)
  })

  it('sends what the server takes, sorted and trimmed', () => {
    const f: PromotionForm = { ...promotionAsForm(saved), name: ' Two for one ', codes: [{ id: 'c1', code: ' TWOFOR ', maxUses: null }, { code: ' ', maxUses: null }, { code: 'NEW', maxUses: 5 }], note: ' ' }
    f.targets[0]!.scope = { category: 'wine', size: ANY_IN_SCOPE }
    const body = promotionBody(f)
    expect([body.name, body.label, body.value, body.buyQuantity, body.freeQuantity, body.minSpendMinor, body.note]).toEqual(['Two for one', 'Two for one', 0, 2, 1, null, null])
    expect(body.codes).toEqual([{ id: 'c1', code: 'TWOFOR', maxUses: null }, { code: 'NEW', maxUses: 5 }])
    expect(body.targets).toEqual([{ role: 'applies', kind: 'bar.product', scope: { category: 'wine' } }, { role: 'requires', kind: 'box-office.ticket', scope: {}, quantity: 1 }])
    expect(body.schedule).toEqual([{ days: [1, 5], from: '17:00', until: '19:00' }])
    expect([body.channel, body.requirementRefs, body.maxPerPerson, body.maxPerSale]).toEqual(['online', ['member'], 1, 2])
    expect(promotionBody({ ...f, batch: { count: 20, prefix: ' SPR ' } })).toMatchObject({ batch: { count: 20, prefix: 'SPR' } })
  })

  it('treats a staff promotion as for anyone at the till, and works out each value', () => {
    const staff = promotionBody({ ...blankPromotion('bar.product'), name: 'Crew', trigger: 'staff', needsReason: true, requirementRefs: ['member'], maxPerPerson: 2 })
    expect([staff.channel, staff.codes, staff.requirementRefs, staff.maxPerPerson, staff.needsReason, staff.value, staff.schedule]).toEqual(['till', [], [], null, true, 1000, null])
    const basket = promotionBody({ ...blankPromotion('bar.product'), name: 'Spend', effect: 'basket_amount_off', amount: 500, minSpend: 2000, maxPerSale: 1 })
    expect([basket.value, basket.minSpendMinor, basket.maxPerSale, basket.buyQuantity]).toEqual([500, 2000, null, null])
    expect(promotionBody({ ...blankPromotion('bar.product'), effect: 'multi_buy', multiBuy: 'price', amount: 900 }).value).toBe(900)
    expect(promotionBody({ ...blankPromotion('bar.product'), effect: 'set_price', amount: null }).value).toBe(0)
    expect(promotionBody({ ...blankPromotion('bar.product'), percent: null }).value).toBe(0)
  })

  it('says what a promotion still needs before it is sent', () => {
    const blank = blankPromotion('bar.product')
    expect(names(promotionErrors(blank, false))).toEqual(['name', 'codes'])
    expect(names(promotionErrors({ ...blank, name: 'A' }, true))).toEqual([])
    expect(names(promotionErrors({ ...blank, name: 'A', codes: [{ code: 'no!', maxUses: null }, { code: 'a b', maxUses: null }] }, false))).toEqual(['codes', 'codes'])
    expect(names(promotionErrors({ ...blank, name: 'A', batch: { count: null, prefix: '' } }, false))).toEqual(['count'])
    expect(names(promotionErrors({ ...blank, name: 'A', trigger: 'staff', percent: null, targets: [], validFrom: 2, validUntil: 1 }, false))).toEqual(['value', 'targets', 'validUntil'])
    expect(names(promotionErrors({ ...blank, name: 'A', trigger: 'automatic', effect: 'amount_off' }, false))).toEqual(['value'])
    expect(names(promotionErrors({ ...blank, name: 'A', trigger: 'automatic', effect: 'multi_buy', buyQuantity: 1, freeQuantity: 1 }, false))).toEqual(['buyQuantity', 'freeQuantity'])
    expect(names(promotionErrors({ ...blank, name: 'A', trigger: 'automatic', effect: 'multi_buy', multiBuy: 'price', amount: null }, false))).toEqual(['value'])
    expect(names(promotionErrors({ ...blank, name: 'A', trigger: 'automatic', schedule: [{ days: [], from: '', until: '' }] }, false))).toEqual(['schedule.0.days', 'schedule.0.times'])
  })
})

describe('code batches', () => {
  it('starts a batch and leaves out an empty prefix', () => {
    expect(blankBatch()).toEqual({ count: 100, prefix: '' })
    expect(batchBody({ count: null, prefix: ' ' })).toEqual({ count: 0 })
  })
})

describe('the pickers that narrow a promotion', () => {
  const kind: PromotionKind = {
    kind: 'box-office.ticket', label: 'Tickets', fields: [
      { id: 'show', label: 'Show', options: [{ value: 'hamlet', label: 'Hamlet' }, { value: 'lear', label: 'Lear' }] },
      { id: 'performance', label: 'Performance', parent: 'show', needsParent: true, options: [{ value: 'h1', label: 'Fri', parent: 'hamlet' }, { value: 'l1', label: 'Sat', parent: 'lear' }, { value: 'all', label: 'Every night' }] },
    ],
  }

  it('shows a child picker once its parent is picked, offering only what the parent allows', () => {
    const x = { kind: 'box-office.ticket', scope: {}, quantity: 1 }
    expect(shownFields(kind, x).map(f => f.id)).toEqual(['show'])
    expect(shownFields(undefined, x)).toEqual([])
    const picked = { ...x, scope: { show: 'hamlet' } }
    expect(shownFields(kind, picked).map(f => f.id)).toEqual(['show', 'performance'])
    expect(fieldOptions(picked, kind.fields[1]!, 'Any').map(o => o.value)).toEqual([ANY_IN_SCOPE, 'h1', 'all'])
    expect(fieldOptions(x, kind.fields[1]!, 'Any')).toHaveLength(4)
  })

  it('clears a child the new pick no longer allows', () => {
    const x = { kind: 'box-office.ticket', scope: { show: 'hamlet', performance: 'h1' } as Record<string, string>, quantity: 1 }
    pickInScope(kind, x, kind.fields[0]!, 'lear')
    expect(x.scope).toEqual({ show: 'lear' })
    x.scope = { show: 'lear', performance: 'all' }
    pickInScope(kind, x, kind.fields[0]!, 'hamlet')
    expect(x.scope).toEqual({ show: 'hamlet', performance: 'all' })
    pickInScope(kind, x, kind.fields[0]!, ANY_IN_SCOPE)
    expect(x.scope).toEqual({ show: ANY_IN_SCOPE })
    pickInScope(undefined, x, kind.fields[0]!, 'lear')
    expect(savedScope(x.scope)).toEqual({ show: 'lear' })
  })
})
