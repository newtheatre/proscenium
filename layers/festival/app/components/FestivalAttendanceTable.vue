<!-- One of attendance's tables (C6): a row for each day, space, collection or production, with the
     tickets scanned, the people counted in and the stars, or a dash where a figure cannot be read.
     A production's name opens it. -->
<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { AttendanceRow } from '../../shared/attendance'

const props = defineProps<{ rows: AttendanceRow[], label: string, heading: string, day?: boolean, link?: (row: AttendanceRow) => string }>()
const { t } = useT()
const { dayNamed } = useDates()
const figure = (n: number | null) => n === null ? '–' : n.toLocaleString('en-GB')
const name = (r: AttendanceRow) => props.day ? dayNamed(r.key) : r.label
const columns = computed<TableColumn<AttendanceRow>[]>(() => [
  { id: 'name', header: props.heading, cell: ({ row }) => name(row.original) },
  { id: 'admitted', header: t('festival.attendance.admitted'), cell: ({ row }) => figure(row.original.admitted), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { id: 'countedIn', header: t('festival.attendance.counted-in'), cell: ({ row }) => figure(row.original.countedIn), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { id: 'stars', header: t('festival.attendance.stars'), cell: ({ row }) => figure(row.original.stars), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
])
</script>

<template>
  <p
    v-if="!rows.length"
    class="text-muted"
  >
    {{ t('festival.attendance.empty') }}
  </p>
  <TableOrList
    v-else
    :rows="rows"
    :columns="columns"
    :label="label"
    :row-key="(r: AttendanceRow) => r.key"
    flush
  >
    <template
      v-if="link"
      #name-cell="{ row }"
    >
      <ULink :to="link(row.original)">
        {{ name(row.original) }}
      </ULink>
    </template>
    <template #item="{ row: r }">
      <RecordListItem
        :name="name(r)"
        :to="link?.(r)"
        :description="[t('festival.attendance.admitted') + ': ' + figure(r.admitted), t('festival.attendance.counted-in') + ': ' + figure(r.countedIn), t('festival.attendance.stars') + ': ' + figure(r.stars)].join(' · ')"
      />
    </template>
  </TableOrList>
</template>
