<!-- Every ask a company's contacts made under its complimentary tickets arrangement (part 13), newest
     first. For a contact (`cancellable`), each ask still open offers Withdraw or Cancel tickets (CT9). -->
<script setup lang="ts">
import type { CompAsk } from '../../shared/views'

const props = defineProps<{ asks: CompAsk[], issuer: boolean, cancellable?: boolean }>()
const emit = defineEmits<{ cancel: [ask: CompAsk] }>()
const { t } = useT()
const dates = useDates()
const { askBadge } = useCompAskWords()
const columns = computed(() => [
  { id: 'performance', header: t('companies.comps.asks.performance') },
  { accessorKey: 'forName', header: t('companies.comps.asks.for') },
  { accessorKey: 'quantity', header: t('companies.comps.asks.tickets') },
  { id: 'state', header: t('companies.comps.asks.state') },
  { accessorKey: 'askedBy', header: t('companies.comps.asks.asked-by') },
  ...(props.cancellable ? [{ id: 'actions', header: '' }] : []),
])
const action = (a: CompAsk) => props.cancellable && a.cancellable ? t(a.state === 'requested' ? 'companies.tickets.withdraw.verb' : 'companies.tickets.cancel.button') : null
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
          <template
            v-if="action(r)"
            #below
          >
            <UButton
              :label="action(r)!"
              color="neutral"
              variant="outline"
              size="sm"
              @click="emit('cancel', r)"
            />
          </template>
        </RecordListItem>
      </template>
      <template #performance-cell="{ row }">
        <span class="block font-medium text-highlighted">{{ row.original.title }}</span>
        <span class="block text-muted">{{ dates.dateTime(row.original.startsAt) }}</span>
      </template>
      <template #state-cell="{ row }">
        <StatusBadge v-bind="askBadge(row.original.state)" />
      </template>
      <template #actions-cell="{ row }">
        <UButton
          v-if="action(row.original)"
          :label="action(row.original)!"
          color="neutral"
          variant="outline"
          size="sm"
          @click="emit('cancel', row.original)"
        />
      </template>
    </TableOrList>
  </PageSection>
</template>
