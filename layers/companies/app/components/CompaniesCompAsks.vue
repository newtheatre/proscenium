<!-- Every ask a company's contacts made under its complimentary tickets arrangement (part 13), newest
     first: the performance, who the tickets are for, how many, where it stands and who asked. -->
<script setup lang="ts">
import type { CompAsk } from '../../shared/views'

defineProps<{ asks: CompAsk[], issuer: boolean }>()
const { t } = useT()
const dates = useDates()
const { askBadge } = useCompAskWords()
const columns = computed(() => [
  { id: 'performance', header: t('companies.comps.asks.performance') },
  { accessorKey: 'forName', header: t('companies.comps.asks.for') },
  { accessorKey: 'quantity', header: t('companies.comps.asks.tickets') },
  { id: 'state', header: t('companies.comps.asks.state') },
  { accessorKey: 'askedBy', header: t('companies.comps.asks.asked-by') },
])
</script>

<template>
  <PageSection
    :title="t('companies.comps.asks.title')"
    :description="t('companies.comps.asks.description')"
  >
    <p
      v-if="!issuer"
      class="text-sm text-muted"
    >
      {{ t('companies.comps.no-reasons') }}
    </p>
    <p
      v-else-if="!asks.length"
      class="text-sm text-muted"
    >
      {{ t('companies.comps.asks.none') }}
    </p>
    <TableOrList
      v-else
      :rows="asks"
      :columns="columns"
      :label="t('companies.comps.asks.title')"
      :row-key="r => r.requestId"
      flush
    >
      <template #item="{ row: r }">
        <RecordListItem
          :name="t('companies.comps.asks.tickets-for', { count: r.quantity, name: r.forName })"
          :description="[`${r.title}, ${dates.dateTime(r.startsAt)}`, t('companies.comps.asks.asked-by-line', { name: r.askedBy })].join(' · ')"
          align="start"
        >
          <StatusBadge v-bind="askBadge(r.state)" />
        </RecordListItem>
      </template>
      <template #performance-cell="{ row }">
        <span class="block font-medium text-highlighted">{{ row.original.title }}</span>
        <span class="block text-muted">{{ dates.dateTime(row.original.startsAt) }}</span>
      </template>
      <template #state-cell="{ row }">
        <StatusBadge v-bind="askBadge(row.original.state)" />
      </template>
    </TableOrList>
  </PageSection>
</template>
