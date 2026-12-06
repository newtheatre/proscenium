// The "Budgets" crumb, shown only to someone the Budgets list opens for: whoever sees every budget, or a
// holder of one (BC-14). An approver or payer with neither would follow it to a refusal.
export function useBudgetsCrumb() {
  const { t } = useT()
  const { entries } = useViewer()
  return computed(() => entries('console').some(e => e.id === 'budgets.budgets')
    ? [{ label: t('budgets.navigation.budgets.label'), to: '/console/budgets' }]
    : [])
}
