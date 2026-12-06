// The Budgets crumb follows the viewer's console menu, so it never leads to a refusal.
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBudgetsCrumb } from '../../app/composables/useBudgetsCrumb'

afterEach(() => vi.unstubAllGlobals())

const menu = (everyday: string[], setup: string[] = []) => vi.stubGlobal('useNuxtData', (key: string) => ({
  data: ref(key === 'core:navigation:console' ? { items: [], groups: [{ id: 'money', everyday: everyday.map(id => ({ id })), setup: setup.map(id => ({ id })) }] } : undefined),
}))

describe('useBudgetsCrumb', () => {
  it('offers the Budgets crumb to someone the console menu shows Budgets to', () => {
    stubApp(null)
    menu(['budgets.approvals', 'budgets.budgets'])
    expect(useBudgetsCrumb().value).toEqual([{ label: 'budgets.navigation.budgets.label', to: '/console/budgets' }])
  })

  it('leaves it out for an approver who neither holds a budget nor sees them all, or before the menu has come', () => {
    stubApp(null)
    menu(['budgets.approvals'], ['budgets.categories'])
    expect(useBudgetsCrumb().value).toEqual([])
    vi.stubGlobal('useNuxtData', () => ({ data: ref(undefined) }))
    expect(useBudgetsCrumb().value).toEqual([])
  })
})
