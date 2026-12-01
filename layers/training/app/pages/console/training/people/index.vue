<!-- K5 People (training-records part 5, "Console"): one row per person and course, the latest training
     record with its standing and dates; filtered by competency, course, standing and lapsing within, and
     exported as it is filtered. Filtered by a competency, each row names the way it is held through
     (R11). The matrix is its picture. -->
<script setup lang="ts">
import { recordsList } from '../../../../../shared/lists'
import type { RowStanding } from '../../../../../server/console-people'

definePageMeta({ layout: 'console' })

interface Row { id: string, personId: string, name: string | null, courseId: string, courseTitle: string, standing: RowStanding, awardedAt: number, expiresAt: number | null, heldThrough: string | null }
interface Options { courses: { value: string, label: string }[], competencies: { value: string, label: string }[], canExport: boolean }

const { t } = useT()
const { day } = useDates()
const { data: options } = useAPI<Options>('/api/training/console/records/options', { key: 'training:record-options', lazy: true, server: false })

const relabel = <T extends Record<string, { label: string }>>(entries: T, prefix: string) =>
  Object.fromEntries(Object.entries(entries).map(([key, v]) => [key, { ...v, label: t(`${prefix}.${key}`) }])) as T
const list = computed(() => ({
  ...recordsList,
  filters: {
    course: { ...recordsList.filters.course, label: t('training.records-list.column.course'), options: options.value?.courses ?? [] },
    competency: { ...recordsList.filters.competency, label: t('training.records-list.competency'), options: options.value?.competencies ?? [] },
    standing: { ...recordsList.filters.standing, label: t('training.records-list.column.standing'), options: recordsList.filters.standing.options.map(o => ({ value: o.value, label: t(`training.records-list.standing.${o.value}`) })) },
    within: { ...recordsList.filters.within, label: t('training.records-list.within'), options: recordsList.filters.within.options.map(o => ({ value: o.value, label: t('training.records-list.days', { count: Number(o.value) }) })) },
  },
  sorts: {
    expires: { ...recordsList.sorts.expires, label: t('training.records-list.column.expires') },
    awarded: { ...recordsList.sorts.awarded, label: t('training.records-list.column.awarded') },
  },
  columns: relabel(recordsList.columns, 'training.records-list.column'),
  views: relabel(recordsList.views, 'training.records-list.view'),
}))
const { nameOf, pageOf } = useAccountName()
const who = (row: Row) => nameOf(row.personId, row.name, t('training.records-list.unnamed'))
</script>

<template>
  <PageList
    :title="t('training.navigation.people.label')"
    route="/api/training/console/records"
    :list="list"
    :row-label="(row: Row) => t('training.records-list.row', { name: who(row), course: row.courseTitle })"
    :row-to="(row: Row) => pageOf(row.personId, id => `/console/people/${encodeURIComponent(id)}?tab=training.account`)"
    export-route="/api/training/console/records/export"
    :can-export="options?.canExport ?? false"
    :empty="{ title: t('training.records-list.empty.title'), description: t('training.records-list.empty.description'), icon: 'i-lucide-users' }"
  >
    <template #primary>
      <UButton
        icon="i-lucide-grid-3x3"
        variant="outline"
        color="neutral"
        :label="t('training.records-list.matrix')"
        to="/console/training/matrix"
      />
    </template>
    <template #cell-person="{ row }">
      {{ who(row as Row) }}
    </template>
    <template #cell-course="{ row }">
      {{ (row as Row).courseTitle }}
    </template>
    <template #cell-standing="{ row }">
      <TrainingStatusBadge :status="(row as Row).standing" />
    </template>
    <template #cell-awarded="{ row }">
      {{ day((row as Row).awardedAt) }}
    </template>
    <template #cell-expires="{ row }">
      {{ (row as Row).expiresAt === null ? t('training.records-list.no-expiry') : day((row as Row).expiresAt!) }}
    </template>
    <template #cell-through="{ row }">
      {{ (row as Row).heldThrough ?? '' }}
    </template>
    <template #card-description="{ row }">
      <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <TrainingStatusBadge :status="(row as Row).standing" />
        <span>{{ (row as Row).courseTitle }}</span>
      </span>
    </template>
  </PageList>
</template>
