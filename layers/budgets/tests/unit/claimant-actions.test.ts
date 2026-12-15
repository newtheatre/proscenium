// The claimant's own steps on a claim and the receipts held in the item dialog, with Nuxt's
// auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useClaimantActions } from '../../app/composables/useClaimantActions'
import { useReceiptPhotos } from '../../app/composables/useReceiptPhotos'
import type { ClaimItem, ClaimView } from '../../app/composables/useClaim'

afterEach(() => vi.unstubAllGlobals())

const confirmWith = (answer: boolean) => {
  const asked: unknown[] = []
  vi.stubGlobal('useConfirm', () => ({
    confirm: async (q: unknown) => {
      asked.push(q)
      return answer
    },
  }))
  return asked
}
const claim = { claim: { title: 'Paint', requestId: null } } as unknown as ClaimView
const item = { id: 'eci_1', description: 'Paint' } as unknown as ClaimItem

describe('useClaimantActions', () => {
  it('asks before removing an item and removes nothing when the claimant says no', async () => {
    const app = stubApp(null)
    const asked = confirmWith(false)
    let refreshed = 0
    const actions = useClaimantActions(ref('ecl_1'), ref(claim), async () => { refreshed++ }, async () => true)
    await actions.removeItem(item)
    expect(asked).toHaveLength(1)
    expect(app.calls).toHaveLength(0)
    expect(refreshed).toBe(0)
  })

  it('marks each item a refused submit names and says why', async () => {
    const refused = { reason: 'Finish the items', fields: { 'items.eci_1.receipt': 'budgets.claim.no-receipt', 'items.eci_2.lineId': 'budgets.claim.line' } }
    const app = stubApp(null, { fail: path => path.endsWith('/submit') ? refused : undefined })
    confirmWith(true)
    const actions = useClaimantActions(ref('ecl_1'), ref(claim), async () => {}, async () => true)
    await actions.submit()
    expect(actions.problems.value).toEqual({ eci_1: 'budgets.screens.claims.needs-receipt', eci_2: 'budgets.screens.claims.needs-line' })
    expect(app.toasts[0]).toMatchObject({ title: 'Finish the items', color: 'error' })
  })

  it('renames the claim keeping its request and route, and lets a refusal reach the dialog', async () => {
    const app = stubApp(null, { fail: () => app.calls.length > 1 ? { reason: 'Too long' } : undefined })
    confirmWith(true)
    let refreshed = 0
    const named = { claim: { title: 'Paint', requestId: 'bsr_1', payRoute: 'cash' } } as unknown as ClaimView
    const actions = useClaimantActions(ref('ecl_1'), ref(named), async () => { refreshed++ }, async () => true)
    await actions.rename('Hamlet set dressing')
    expect(app.calls[0]).toEqual({ path: '/api/budgets/claims/ecl_1', options: { method: 'PATCH', body: { title: 'Hamlet set dressing', requestId: 'bsr_1', payRoute: 'cash' } } })
    expect(refreshed).toBe(1)
    await expect(actions.rename('x')).rejects.toEqual({ reason: 'Too long' })
  })

  it('asks before withdrawing', async () => {
    stubApp(null)
    const asked = confirmWith(true)
    const acted: string[] = []
    const actions = useClaimantActions(ref('ecl_1'), ref(claim), async () => {}, async (path) => {
      acted.push(path)
      return true
    })
    await actions.withdraw()
    expect(asked).toHaveLength(1)
    expect(acted).toEqual(['/withdraw'])
  })
})

describe('useReceiptPhotos', () => {
  it('holds at most five and names a file the upload refuses', async () => {
    const app = stubApp(null, { fail: (path, method) => method === 'POST' && app.calls.length === 2 ? { reason: 'Too large' } : undefined })
    vi.stubGlobal('onBeforeUnmount', () => {})
    const photos = useReceiptPhotos()
    const file = (name: string) => new File(['x'], name, { type: 'application/pdf' })
    photos.add([1, 2, 3, 4, 5, 6].map(n => file(`r${n}.pdf`)))
    expect(photos.files.value).toHaveLength(5)
    photos.remove(4)
    photos.remove(3)
    photos.remove(2)
    const problems = await photos.upload('/api/budgets/claims/ecl_1/items/eci_1/receipts', (name, reason) => `${name}: ${reason}`)
    expect(app.calls.map(c => c.options?.query)).toEqual([{ name: 'r1.pdf' }, { name: 'r2.pdf' }])
    expect(problems).toEqual(['r2.pdf: Too large'])
    expect(photos.busy.value).toBe(false)
  })
})
