// The Budgets crumb follows the viewer's console menu, so it never leads to a refusal.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBudgetsCrumb } from '../../app/composables/useBudgetsCrumb'

afterEach(() => vi.unstubAllGlobals())

const viewing = (ids: string[]) => vi.stubGlobal('useViewer', () => ({ entries: () => ids.map(id => ({ id })) }))

describe('useBudgetsCrumb', () => {
  it('offers the Budgets crumb to someone the list opens for', () => {
    stubApp(null)
    viewing(['budgets.approvals', 'budgets.budgets'])
    expect(useBudgetsCrumb().value).toEqual([{ label: 'budgets.navigation.budgets.label', to: '/console/budgets' }])
  })

  it('leaves it out for an approver who neither holds a budget nor sees them all', () => {
    stubApp(null)
    viewing(['budgets.approvals'])
    expect(useBudgetsCrumb().value).toEqual([])
  })
})
