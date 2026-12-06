// A loans list row's menu (S4): approve and decline where this person may, the desk once agreed.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useLoanRowActions } from '../../app/composables/useLoanRowActions'
import type { LoanRow } from '../../shared/loans'

afterEach(() => vi.unstubAllGlobals())

const loan = (id: string, state: string, departmentId = 'tech') => ({ id, state, departmentId, borrower: id }) as LoanRow
const allowed = ref({ lending: [{ id: 'tech' }], issuing: [{ id: 'tech' }, { id: 'cos' }] })

function setUp(fail = false) {
  const app = stubApp(null, { fail: () => fail ? { reason: 'A line is in the way.', remedy: 'Take it off.' } : undefined })
  const refreshes = { count: 0 }
  const actions = useLoanRowActions(allowed, async () => { refreshes.count++ })
  return { app, refreshes, actions }
}
const labels = (items: { label?: string }[]) => items.map(i => i.label)

describe('useLoanRowActions', () => {
  it('offers approve and decline on a request only in a department this person lends from', () => {
    const { actions } = setUp()
    expect(labels(actions.rowActions(loan('a', 'requested')))).toEqual(['inventory.loan.approve', 'inventory.loan.decline'])
    expect(actions.rowActions(loan('b', 'requested', 'cos'))).toEqual([])
  })

  it('sends an agreed loan to the desk to hand out, and one that is out to be taken back', () => {
    const { actions } = setUp()
    expect(actions.rowActions(loan('a', 'approved', 'cos'))).toMatchObject([{ label: 'inventory.loan.desk-out', to: '/console/inventory/desk?loan=a' }])
    expect(actions.rowActions(loan('b', 'out'))).toMatchObject([{ label: 'inventory.loan.desk-back', to: '/console/inventory/desk?loan=b' }])
    expect(actions.rowActions(loan('c', 'returned'))).toEqual([])
    expect(useLoanRowActions(ref(null), async () => {}).rowActions(loan('d', 'out'))).toEqual([])
  })

  it('approves from the row and reloads the list', async () => {
    const { app, refreshes, actions } = setUp()
    const [approve] = actions.rowActions(loan('a', 'requested')) as { onSelect: () => void }[]
    approve!.onSelect()
    await vi.waitFor(() => expect(refreshes.count).toBe(1))
    expect(app.calls).toEqual([{ path: '/api/inventory/loans/a/approve', options: { method: 'POST', body: {} } }])
    expect(app.toasts).toEqual([{ title: 'inventory.loan.approved', color: 'success' }])
  })

  it('says why approval was refused, with the way to the loan', async () => {
    const { app, actions } = setUp(true)
    const [approve] = actions.rowActions(loan('a', 'requested')) as { onSelect: () => void }[]
    approve!.onSelect()
    await vi.waitFor(() => expect(app.toasts).toHaveLength(1))
    expect(app.toasts[0]).toMatchObject({ title: 'A line is in the way.', description: 'Take it off.', color: 'error', actions: [{ to: '/console/inventory/loans/a' }] })
  })

  it('declines the chosen row with its note, and keeps the dialog open on a refusal', async () => {
    const ok = setUp()
    const [, decline] = ok.actions.rowActions(loan('a', 'requested')) as { onSelect: () => void }[]
    decline!.onSelect()
    expect(ok.actions.declining.value?.id).toBe('a')
    expect(await ok.actions.decline('Not this week')).toBe(true)
    expect(ok.app.calls[0]).toEqual({ path: '/api/inventory/loans/a/decline', options: { method: 'POST', body: { note: 'Not this week' } } })
    expect(ok.actions.declining.value).toBeNull()
    expect(await ok.actions.decline('again')).toBe(false)

    const refused = setUp(true)
    refused.actions.declining.value = loan('b', 'requested')
    expect(await refused.actions.decline('')).toBe(false)
    expect(refused.actions.declining.value?.id).toBe('b')
    expect(refused.actions.refusal.value?.reason).toBe('A line is in the way.')
  })
})
