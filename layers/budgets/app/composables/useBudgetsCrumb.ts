// The "Budgets" crumb, shown only to someone the console menu shows Budgets to: whoever sees every budget,
// or a holder of one (BC-14). An approver or payer with neither would follow it to a refusal.
interface ConsoleMenu { items: { id: string }[], groups: { everyday: { id: string }[], setup: { id: string }[] }[] }

export function useBudgetsCrumb() {
  const { t } = useT()
  // The console's layout fetches its menu; this only reads it.
  const menu = useNuxtData<ConsoleMenu>('core:navigation:console').data
  const shown = computed(() => [...menu.value?.items ?? [], ...(menu.value?.groups ?? []).flatMap(g => [...g.everyday, ...g.setup])].some(e => e.id === 'budgets.budgets'))
  return computed(() => shown.value ? [{ label: t('budgets.navigation.budgets.label'), to: '/console/budgets' }] : [])
}
