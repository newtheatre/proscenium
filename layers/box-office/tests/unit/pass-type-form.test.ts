// A pass's form: its blank state, the way to and from the server's shape, and what it checks first.
import { describe, expect, it, vi } from 'vitest'
import { needs } from '../../../core/app/utils/needs'
import { blankPassPrice, blankPassType, passTypeAsForm, passTypeBody, passTypeErrors, passTypeUnusual, type PassTypeRow } from '../../app/utils/passTypeForm'

vi.stubGlobal('translate', (key: string) => key)
vi.stubGlobal('needs', needs)

const row: PassTypeRow = {
  id: 'pt_1', name: 'Season pass', description: null, covers: 'productions', seasonId: null, coversFrom: null, coversUntil: null, productionIds: ['p1'],
  perShow: 'once', uses: null, holder: 'auto', reserveUnpaid: true, bookAhead: true, recheck: false, channel: 'all', onSale: true, saleFrom: null, saleUntil: null, active: true,
  prices: [
    { id: 'pp_1', name: 'Adult', amountMinor: 3000, requirementRefs: [], proofNote: null, insteadOf: ['tt_1'], active: true, sold: 2 },
    { id: 'pp_2', name: 'Old', amountMinor: 1000, requirementRefs: [], proofNote: null, insteadOf: [], active: false, sold: 0 },
  ],
  held: 2, unpaid: 0,
}

describe('the pass form', () => {
  it('starts with one empty price and the usual choices', () => {
    const f = blankPassType()
    expect(f.prices).toEqual([blankPassPrice()])
    expect(passTypeUnusual(f)).toBe(false)
  })

  it('reads a pass with its retired prices left out, and sends it back as it was', () => {
    const f = passTypeAsForm(row)
    expect(f.prices.map(p => p.id)).toEqual(['pp_1'])
    expect(f.description).toBe('')
    const body = passTypeBody(f)
    expect(body).toMatchObject({ name: 'Season pass', description: null, covers: 'productions', productionIds: ['p1'], seasonId: null, uses: null })
    expect(body.prices).toEqual([{ id: 'pp_1', name: 'Adult', amountMinor: 3000, requirementRefs: [], proofNote: null, insteadOf: ['tt_1'], active: true }])
  })

  it('sends only what the chosen cover needs, and a new price with no id', () => {
    const f = { ...blankPassType(), name: '  Festival  ', covers: 'season' as const, seasonId: 's1', productionIds: ['p1'] }
    f.prices = [{ ...blankPassPrice(), name: 'Adult', amountMinor: 1500 }]
    const body = passTypeBody(f)
    expect(body).toMatchObject({ name: 'Festival', productionIds: [], seasonId: 's1' })
    expect(body.prices[0]).not.toHaveProperty('id')
  })

  it('counts a choice away from the usual, and a cover window on shows or a season', () => {
    expect(passTypeUnusual({ ...blankPassType(), channel: 'desk' })).toBe(true)
    expect(passTypeUnusual({ ...blankPassType(), coversFrom: 1 })).toBe(true)
    expect(passTypeUnusual({ ...blankPassType(), covers: 'dates', coversFrom: 1, coversUntil: 2 })).toBe(false)
  })

  it('names each missing field by the body key it sends', () => {
    expect(passTypeErrors(blankPassType()).map(e => e.name)).toEqual(['name', 'productionIds', 'prices.0.name', 'prices.0.amountMinor'])
    expect(passTypeErrors({ ...blankPassType(), name: 'A', covers: 'season' }).map(e => e.name)).toContain('seasonId')
    expect(passTypeErrors({ ...blankPassType(), name: 'A', covers: 'dates', coversFrom: 1 }).map(e => e.name)).toContain('coversUntil')
    expect(passTypeErrors({ ...passTypeAsForm(row) })).toEqual([])
  })
})
