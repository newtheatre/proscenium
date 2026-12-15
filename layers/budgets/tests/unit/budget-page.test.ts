// The budget page's line order and its workflow buttons, with Nuxt's auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref, watch } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useLineOrder } from '../../app/composables/useLineOrder'
import { useBudgetWorkflow } from '../../app/composables/useBudgetWorkflow'

afterEach(() => vi.unstubAllGlobals())

type Kind = 'expense' | 'income'
const line = (id: string, kind: Kind, archivedAt: number | null = null) => ({ id, kind, archivedAt })

describe('useLineOrder', () => {
  it('keeps live lines by kind, moves one within its kind and saves expenses before income', async () => {
    stubApp(null)
    vi.stubGlobal('watch', watch)
    const lines = ref([line('a', 'expense'), line('i', 'income'), line('b', 'expense'), line('x', 'expense', 1)])
    const saved: string[][] = []
    const order = useLineOrder(() => lines.value, async (ids) => { saved.push(ids) })
    expect(order.expenses.value.map(l => l.id)).toEqual(['a', 'b'])
    expect(order.archived.value.map(l => l.id)).toEqual(['x'])
    expect(order.place(order.expenses.value[0]!)).toEqual({ first: true, last: false })

    order.move(order.expenses.value[1]!, -1)
    expect(saved).toEqual([['b', 'a', 'i']])
    order.move(order.incomes.value[0]!, 1)
    order.reorder('expense', { id: 'a', from: 0, to: 1 })
    expect(saved).toHaveLength(1)

    lines.value = [line('c', 'expense')]
    await nextTick()
    expect(order.ordered.value.map(l => l.id)).toEqual(['c'])
  })
})

describe('useBudgetWorkflow', () => {
  const standing = (over: Record<string, unknown> = {}) => ({ state: 'draft' as const, canManage: true, canApprove: false, ownProposal: false, hasAmounts: true, ...over })

  it('offers each step to whoever may take it and posts it, toasting a refusal', async () => {
    const app = stubApp(null, { fail: path => path.endsWith('/approve') ? { reason: 'Not yours' } : undefined })
    let s: ReturnType<typeof standing> | Record<string, unknown> = standing()
    let reloads = 0
    const complaints: unknown[] = []
    const flow = useBudgetWorkflow(() => 'bud_1', () => s as ReturnType<typeof standing>, { reload: async () => { reloads++ }, complain: e => complaints.push(e) })
    expect(flow.pageActions.value.map(a => a.label)).toEqual(['budgets.screens.propose.action', 'budgets.screens.rename.action'])
    await flow.pageActions.value[0]!.onSelect()
    expect(app.calls[0]).toMatchObject({ path: '/api/budgets/budgets/bud_1/propose', options: { method: 'POST' } })
    expect(reloads).toBe(1)

    s = standing({ state: 'proposed', canManage: false, canApprove: true })
    const proposed = useBudgetWorkflow(() => 'bud_1', () => s as ReturnType<typeof standing>, { reload: async () => { reloads++ }, complain: e => complaints.push(e) })
    expect(proposed.pageActions.value.map(a => a.label)).toEqual(['budgets.screens.approve.action', 'budgets.screens.send-back.action'])
    await proposed.pageActions.value[0]!.onSelect()
    expect(complaints).toEqual([{ reason: 'Not yours' }])
    proposed.pageActions.value[1]!.onSelect()
    expect(proposed.noting.value).toBe('send-back')

    s = standing({ state: 'proposed', canApprove: true, ownProposal: true, canManage: false })
    const own = useBudgetWorkflow(() => 'bud_1', () => s as ReturnType<typeof standing>, { reload: async () => {}, complain: () => {} })
    expect(own.pageActions.value.map(a => a.label)).toEqual(['budgets.screens.send-back.action'])
    expect(useBudgetWorkflow(() => 'bud_1', () => standing({ hasAmounts: false }), { reload: async () => {}, complain: () => {} }).pageActions.value[0]!.disabled).toBe(true)
  })
})
