<!-- A table of elections (screen 12) on a laptop and a list on a phone: title, state, voting window
     and, for whoever may see counts, how many have voted. -->
<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { ElectionListing } from '../../shared/views'

type Row = ElectionListing['elections'][number]

const props = defineProps<{ rows: Row[], label: string, showTurnout: boolean }>()
const { t } = useT()
const { range } = useDates()
const { electionStatus } = useElectionWords()
const to = (row: Row) => `/console/elections/${encodeURIComponent(row.id)}`
const windowOf = (row: Row) => range(row.votingOpensAt, row.votingClosesAt, 'dateTime')
function turnoutOf(row: Row): string {
  if (!row.turnout) return t('elections.list.turnout-unknown')
  return row.turnout.entitled ? t('elections.list.turnout-of', { voted: row.turnout.voted, entitled: row.turnout.entitled }) : t('elections.list.turnout', { count: row.turnout.voted })
}
const lineOf = (row: Row) => props.showTurnout ? `${windowOf(row)} · ${turnoutOf(row)}` : windowOf(row)
const columns = computed<TableColumn<Row>[]>(() => [
  { accessorKey: 'title', header: t('elections.list.title') },
  { id: 'state', header: t('elections.list.state') },
  { id: 'window', header: t('elections.list.window') },
  ...props.showTurnout ? [{ id: 'turnout', header: t('elections.list.turnout-heading') }] : [],
])
</script>

<template>
  <TableOrList
    :rows="rows"
    :columns="columns"
    :label="label"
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
        :description="lineOf(row)"
      >
        <StatusBadge v-bind="electionStatus(row.state)" />
      </RecordListItem>
    </template>
  </TableOrList>
</template>
