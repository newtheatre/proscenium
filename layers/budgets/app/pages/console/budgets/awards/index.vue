<!-- Funding awards (BC-38): every award to a company, offered and accepted first, with the ones that
     ended below a divider. New opens the terms; saving opens the draft to offer. -->
<script setup lang="ts">
import type { AwardChoices } from '../../../../components/BudgetsAwardDialog.vue'
import type { AwardState } from '../../../../composables/useBudgetText'

interface Row { id: string, title: string, companyName: string | null, productionTitle: string, lineName: string, amountMinor: number, currency: string, state: AwardState }

const { t } = useT()
const text = useBudgetText()
const { data, status, error, refresh } = await useAPI<AwardChoices & { awards: Row[] }>('/api/budgets/awards', { key: 'budgets:awards' })
const ENDED: AwardState[] = ['declined', 'withdrawn', 'closed']
const live = computed(() => (data.value?.awards ?? []).filter(a => !ENDED.includes(a.state)))
const ended = computed(() => (data.value?.awards ?? []).filter(a => ENDED.includes(a.state)))
const creating = ref(false)
const name = (a: Row) => `${a.companyName ?? t('budgets.screens.awards.unknown-company')}: ${a.title}`
const describe = (a: Row) => `${text.money(a.amountMinor, a.currency)} · ${t('budgets.screens.awards.for', { production: a.productionTitle, line: a.lineName })}`
</script>

<template>
  <PageFrame
    :title="t('budgets.navigation.awards.label')"
    :description="t('budgets.screens.awards.help')"
    :trail="[{ label: t('budgets.navigation.budgets.label'), to: '/console/budgets' }]"
  >
    <template #primary>
      <PageActions :actions="[{ label: t('budgets.screens.awards.new'), icon: 'i-lucide-plus', onSelect: () => { creating = true } }]" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.awards.length"
        icon="i-lucide-award"
        :title="t('budgets.screens.awards.empty')"
        :description="t('budgets.screens.awards.empty-help')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="live.length"
          :label="t('budgets.navigation.awards.label')"
        >
          <RecordListItem
            v-for="a in live"
            :key="a.id"
            :to="`/console/budgets/awards/${a.id}`"
            icon="i-lucide-award"
            :name="name(a)"
            :description="describe(a)"
          >
            <template #below>
              <StatusBadge v-bind="text.awardState(a.state)" />
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('budgets.screens.awards.ended')"
          :count="ended.length"
        >
          <RecordList :label="t('budgets.screens.awards.ended')">
            <RecordListItem
              v-for="a in ended"
              :key="a.id"
              :to="`/console/budgets/awards/${a.id}`"
              icon="i-lucide-award"
              :name="name(a)"
              :description="`${describe(a)} · ${text.awardState(a.state).label}`"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <BudgetsAwardDialog
      v-if="data"
      v-model:open="creating"
      :choices="data"
      @saved="(id: string) => navigateTo(`/console/budgets/awards/${id}`)"
    />
  </PageFrame>
</template>
