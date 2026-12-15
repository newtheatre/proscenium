// Saving an item: a new claim's first item makes the claim, others are added or changed, and the line
// charged is remembered in the browser for the next item.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { lastLine, useClaimItemSave, type ItemBody } from '../../app/composables/useClaimItemSave'

let kept: Record<string, string>
beforeEach(() => {
  kept = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v } })
})
afterEach(() => vi.unstubAllGlobals())

const body: ItemBody = { spentOn: '2026-12-01', description: 'Paint for the Hamlet set', supplier: null, amountMinor: 1_250, lineId: 'bln_set', categoryId: null, noReceiptReason: null }

describe('useClaimItemSave', () => {
  it('makes the claim with its first item, under the dialog\'s key, and remembers the line', async () => {
    const app = stubApp(null, { reply: () => ({ claimId: 'ecl_1', itemId: 'eci_1' }) })
    const saved = await useClaimItemSave()({ claimId: null, requestId: 'bsr_1', key: 'k1', remember: true }, body)
    expect(saved).toEqual({ claimId: 'ecl_1', itemId: 'eci_1' })
    expect(app.calls).toEqual([{ path: '/api/budgets/claims', options: { method: 'POST', headers: { 'idempotency-key': 'k1' }, body: { requestId: 'bsr_1', item: body } } }])
    expect(lastLine([{ id: 'bln_other' }, { id: 'bln_set' }])).toBe('bln_set')
  })

  it('adds an item to a claim, or changes one, and keeps an award\'s line out of memory', async () => {
    const app = stubApp(null, { reply: (_path, method) => method === 'POST' ? { itemId: 'eci_2' } : {} })
    const save = useClaimItemSave()
    expect(await save({ claimId: 'ecl_1', key: 'k', remember: false }, body)).toEqual({ claimId: 'ecl_1', itemId: 'eci_2' })
    expect(await save({ claimId: 'ecl_1', itemId: 'eci_1', key: 'k', remember: false }, body)).toEqual({ claimId: 'ecl_1', itemId: 'eci_1' })
    expect(app.calls.map(c => [c.options?.method, c.path])).toEqual([['POST', '/api/budgets/claims/ecl_1/items'], ['PATCH', '/api/budgets/claims/ecl_1/items/eci_1']])
    expect(lastLine([{ id: 'bln_set' }])).toBeUndefined()
  })

  it('remembers nothing when the save is refused', async () => {
    stubApp(null, { fail: () => ({ reason: 'Choose a spending line of an approved budget.' }) })
    await expect(useClaimItemSave()({ claimId: null, key: 'k', remember: true }, body)).rejects.toMatchObject({ reason: expect.any(String) })
    expect(lastLine([{ id: 'bln_set' }])).toBeUndefined()
  })
})

describe('lastLine', () => {
  it('offers the remembered line only while it is still offered, and nothing where storage is refused', () => {
    kept['budgets:last-line'] = 'bln_gone'
    expect(lastLine([{ id: 'bln_set' }])).toBeUndefined()
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied') } })
    expect(lastLine([{ id: 'bln_set' }])).toBeUndefined()
  })
})
