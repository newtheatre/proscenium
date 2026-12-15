<!-- Funding awards (BC-39): the awards offered to the companies the person acts for, waiting answers
     first, each opening its offer. Only shown on My account while one of them is live. -->
<script setup lang="ts">
import type { AwardState } from '../../../composables/useBudgetText'

interface MyAward { id: string, title: string, companyName: string | null, productionTitle: string, amountMinor: number, currency: string, respondBy: string | null, state: AwardState }

const { t } = useT()
const { day } = useDates()
const text = useBudgetText()
const { data, status, error, refresh } = await useAPI<{ awards: MyAward[] }>('/api/budgets/funding', { key: 'budgets:funding' })
const describe = (a: MyAward) => [a.companyName, a.productionTitle, text.money(a.amountMinor, a.currency)].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="t('budgets.navigation.funding.label')"
    :description="t('budgets.screens.funding.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.awards.length"
        icon="i-lucide-hand-coins"
        :title="t('budgets.screens.funding.none')"
        :description="t('budgets.screens.funding.none-description')"
      />
      <RecordList
        v-else
        :label="t('budgets.navigation.funding.label')"
      >
        <RecordListItem
          v-for="a in data.awards"
          :key="a.id"
          :name="a.title"
          :description="describe(a)"
          :to="`/account/funding/${a.id}`"
        >
          <span
            v-if="a.state === 'offered' && a.respondBy"
            class="text-sm text-muted"
          >{{ t('budgets.screens.funding.answer-by', { day: day(a.respondBy) }) }}</span>
          <StatusBadge v-bind="text.awardState(a.state)" />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
