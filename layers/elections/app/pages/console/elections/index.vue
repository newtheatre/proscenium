<!-- Elections (screen 12): every election, newest voting first, with its state, voting window and,
     for whoever may see counts, how many have voted. Managers start a new one here. -->
<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { ElectionListing } from '../../../../shared/views'

type Row = ElectionListing['elections'][number]

const { t } = useT()
const { range } = useDates()
const { electionStatus } = useElectionWords()
const { data, status, error, refresh } = await useAPI<ElectionListing>('/api/elections', { key: 'elections:list' })
const to = (row: Row) => `/console/elections/${encodeURIComponent(row.id)}`
const windowOf = (row: Row) => range(row.votingOpensAt, row.votingClosesAt, 'dateTime')
function turnoutOf(row: Row): string {
  if (!row.turnout) return t('elections.list.turnout-unknown')
  return row.turnout.entitled ? t('elections.list.turnout-of', { voted: row.turnout.voted, entitled: row.turnout.entitled }) : t('elections.list.turnout', { count: row.turnout.voted })
}
const columns = computed<TableColumn<Row>[]>(() => [
  { accessorKey: 'title', header: t('elections.list.title') },
  { id: 'state', header: t('elections.list.state') },
  { id: 'window', header: t('elections.list.window') },
  { id: 'turnout', header: t('elections.list.turnout-heading') },
])
</script>

<template>
  <PageFrame :title="t('elections.navigation.elections.label')">
    <template #primary>
      <UButton
        v-if="data?.mayManage"
        icon="i-lucide-plus"
        to="/console/elections/new"
        :label="t('elections.list.new')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.elections.length"
        icon="i-lucide-vote"
        :title="t('elections.list.none.title')"
        :description="t('elections.list.none.description')"
      />
      <TableOrList
        v-else
        :rows="data.elections"
        :columns="columns"
        :label="t('elections.navigation.elections.label')"
        :to="to"
        :row-key="row => row.id"
      >
        <template #state-cell="{ row }">
          <StatusBadge v-bind="electionStatus(row.original.state)" />
        </template>
        <template #window-cell="{ row }">
          {{ windowOf(row.original) }}
        </template>
        <template #turnout-cell="{ row }">
          {{ turnoutOf(row.original) }}
        </template>
        <template #item="{ row }">
          <RecordListItem
            :to="to(row)"
            :name="row.title"
            :description="`${windowOf(row)} · ${turnoutOf(row)}`"
          >
            <StatusBadge v-bind="electionStatus(row.state)" />
          </RecordListItem>
        </template>
      </TableOrList>
    </DataBoundary>
  </PageFrame>
</template>
