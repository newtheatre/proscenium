<!-- Budgets: every budget of a finance year, or "Your budgets" (those the viewer holds), with what it
     plans to spend, what has been spent and what is left, and a bar for each. Closed ones sit below a divider. -->
<script setup lang="ts">
type BudgetState = 'draft' | 'proposed' | 'approved' | 'closed'
interface Totals { budgetedMinor: number, committedMinor: number, actualMinor: number, remainingMinor: number }
interface Row { id: string, name: string, scope: string, subject: string | null, state: BudgetState, currency: string, totals: Totals }

const { t } = useT()
const text = useBudgetText()
// The year, kind and search live in the address, so going back or sharing the link keeps them.
const route = useRoute()
const asked = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : undefined
const setAsked = (key: string, value: string | undefined) => navigateTo({ query: { ...route.query, [key]: value || undefined } }, { replace: true })
// "Your budgets" (?mine=true) narrows the list to the budgets the viewer holds; a holder who sees no others gets only those.
const query = computed(() => ({ year: asked('year'), mine: asked('mine') }))
const { data, status, error, refresh } = await useAPI<{ year: string, years: string[], budgets: Row[], canManage: boolean, seesAll: boolean, holdsAny: boolean }>('/api/budgets/budgets', { key: 'budgets:list', query, watch: [query] })
const yours = computed(() => !data.value?.seesAll || asked('mine') === 'true')
const which = computed({ get: () => yours.value ? 'mine' : 'all', set: value => setAsked('mine', value === 'mine' ? 'true' : undefined) })
const whichItems = computed(() => [{ value: 'all', label: t('budgets.screens.list.all-budgets') }, { value: 'mine', label: t('budgets.screens.list.yours') }])
const year = computed({ get: () => asked('year') ?? data.value?.year, set: value => setAsked('year', value) })
const years = computed(() => (data.value?.years ?? []).map(y => ({ value: y, label: text.year(y) })))
// Search by name or what it is for; the kind narrows to productions, departments, seasons or general.
const search = ref(asked('q') ?? '')
watch(search, value => setAsked('q', value.trim() || undefined))
const searching = ref(!!asked('q'))
const scope = computed({ get: () => asked('kind') ?? 'all', set: value => setAsked('kind', value === 'all' ? undefined : value) })
const scopes = computed(() => ['all', 'production', 'department', 'season', 'general'].map(s => ({ value: s, label: t(s === 'all' ? 'budgets.screens.list.all-kinds' : `budgets.screens.scopes.${s}`) })))
const shown = computed(() => {
  const words = search.value.trim().toLowerCase()
  return (data.value?.budgets ?? []).filter(b => (scope.value === 'all' || b.scope === scope.value) && (!words || `${b.name} ${b.subject ?? ''}`.toLowerCase().includes(words)))
})
const open = computed(() => shown.value.filter(b => b.state !== 'closed'))
const closed = computed(() => shown.value.filter(b => b.state === 'closed'))
// A production's Budget tab links here with ?new=production&productionId=… to start its budget.
const forProduction = computed(() => route.query.new === 'production' && typeof route.query.productionId === 'string' ? route.query.productionId : undefined)
const creating = ref(!!forProduction.value)

function describe(b: Row) {
  const parts = [t(`budgets.screens.scopes.${b.scope}`), b.subject && b.subject !== b.name ? b.subject : null, text.state(b.state).label]
  return parts.filter(Boolean).join(' · ')
}
function spent(b: Row) {
  return t('budgets.screens.list.spent-of', { spent: text.money(b.totals.actualMinor + b.totals.committedMinor, b.currency), budgeted: text.money(b.totals.budgetedMinor, b.currency) })
}
// The year's budgets and every line's figures as a spreadsheet (BC-37).
const exportMenu = computed(() => !data.value?.seesAll ? [] : [{ label: t('budgets.screens.list.export'), icon: 'i-lucide-download', to: `/api/budgets/export.csv${year.value ? `?year=${year.value}` : ''}`, external: true }])
const over = (b: Row) => b.totals.remainingMinor < 0
const share = (b: Row) => b.totals.budgetedMinor ? Math.min(100, Math.round(100 * (b.totals.actualMinor + b.totals.committedMinor) / b.totals.budgetedMinor)) : 0 // not-policy: a percentage
</script>

<template>
  <PageFrame
    :title="t('budgets.navigation.budgets.label')"
    :description="yours ? t('budgets.screens.list.yours-help') : undefined"
  >
    <template #primary>
      <SearchToggle
        v-if="data?.budgets.length"
        v-model="search"
        v-model:open="searching"
        :label="t('budgets.screens.list.search')"
      />
      <PageActions
        :actions="data?.canManage ? [{ label: t('budgets.screens.new.title'), icon: 'i-lucide-plus', onSelect: () => { creating = true } }] : []"
        :menu="exportMenu"
      />
    </template>
    <template #toolbar>
      <USelect
        v-if="data?.seesAll && data.holdsAny"
        v-model="which"
        :items="whichItems"
        :aria-label="t('budgets.screens.list.which')"
        class="min-w-40"
      />
      <USelect
        v-model="year"
        :items="years"
        :aria-label="t('budgets.screens.list.year')"
        class="min-w-40"
      />
      <USelect
        v-model="scope"
        :items="scopes"
        :aria-label="t('budgets.screens.list.kind')"
        class="min-w-40"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.budgets.length"
        icon="i-lucide-piggy-bank"
        :title="t(yours ? 'budgets.screens.list.yours-empty' : 'budgets.screens.list.empty')"
        :description="t(yours ? 'budgets.screens.list.yours-empty-help' : 'budgets.screens.list.empty-help')"
        :action="data?.canManage ? { label: t('budgets.screens.new.title'), icon: 'i-lucide-plus', onClick: () => { creating = true } } : undefined"
      />
      <EmptyState
        v-else-if="!shown.length"
        icon="i-lucide-search-x"
        :title="t('budgets.screens.list.none-match')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="open.length"
          :label="t(yours ? 'budgets.screens.list.yours' : 'budgets.navigation.budgets.label')"
        >
          <RecordListItem
            v-for="b in open"
            :key="b.id"
            :to="`/console/budgets/${b.id}`"
            icon="i-lucide-piggy-bank"
            :name="b.name"
            :description="describe(b)"
          >
            <template #below>
              <div class="mt-2 flex items-center gap-3">
                <UProgress
                  :model-value="share(b)"
                  :color="over(b) ? 'warning' : 'primary'"
                  size="sm"
                  class="max-w-64"
                  :aria-label="spent(b)"
                />
                <span class="text-sm text-muted">{{ spent(b) }}<template v-if="over(b)"> · {{ t('budgets.screens.over') }}</template></span>
              </div>
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('budgets.screens.list.closed')"
          :count="closed.length"
        >
          <RecordList :label="t('budgets.screens.list.closed')">
            <RecordListItem
              v-for="b in closed"
              :key="b.id"
              :to="`/console/budgets/${b.id}`"
              icon="i-lucide-piggy-bank"
              :name="b.name"
              :description="`${describe(b)} · ${spent(b)}`"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <BudgetsNewDialog
      v-model:open="creating"
      :production-id="forProduction"
      @created="(id: string) => navigateTo(`/console/budgets/${id}`)"
    />
  </PageFrame>
</template>
