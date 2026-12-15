<!-- Volunteer hours, under People (Front of house specification, part 5, "Console"): for a range of
     the theatre's days, each person's shifts worked, hours and no-shows, with the total. Export gives
     the same as a CSV file. The range is kept in the address. Reading it is audited. -->
<script setup lang="ts">
import { today } from '@internationalized/date'

interface Row {
  accountId: string
  name: string
  shiftsWorked: number
  minutes: number
  noShows: number
}

const { t } = useT()
const { zone } = useDates()
const route = useRoute()
const router = useRouter()

// The theatre's current calendar year by default.
const year = today(zone.value).year
const range = computed({
  get: () => ({ start: (route.query.from as string | undefined) ?? `${year}-01-01`, end: (route.query.to as string | undefined) ?? `${year}-12-31` }),
  set: (v: { start: string, end: string }) => {
    if (v.start && v.end) void router.replace({ query: { ...route.query, from: v.start, to: v.end } })
  },
})
const query = computed(() => ({ fromDay: range.value.start, toDay: range.value.end }))
const { data, status, error, refresh } = await useAPI<{ rows: Row[], totalMinutes: number }>('/api/front-of-house/hours', { key: 'front-of-house:hours', query })
const exportTo = computed(() => `/api/front-of-house/hours/export?${new URLSearchParams(query.value).toString()}`)

const hours = (minutes: number) => t('front-of-house.hours.count', { count: Math.round(minutes / 6) / 10 }) // not-policy: hours to one decimal place
const figure = { class: { th: 'text-end', td: 'text-end tabular-nums' } }
const columns = computed(() => [
  { accessorKey: 'name', header: t('front-of-house.hours.person') },
  { accessorKey: 'shiftsWorked', header: t('front-of-house.hours.shifts'), meta: figure },
  { id: 'hours', header: t('front-of-house.hours.hours'), meta: figure },
  { accessorKey: 'noShows', header: t('front-of-house.hours.no-shows'), meta: figure },
])
</script>

<template>
  <PageFrame
    :title="t('front-of-house.navigation.hours.label')"
    :description="t('front-of-house.hours.description')"
  >
    <template #primary>
      <UButton
        :to="exportTo"
        external
        download
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :label="t('front-of-house.hours.export')"
      />
    </template>
    <UFormField
      :label="t('front-of-house.hours.range')"
      class="mb-6 max-w-sm"
    >
      <FieldDateRange v-model="range" />
    </UFormField>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <FactStrip
            :facts="[
              { label: t('front-of-house.hours.people'), value: String(d.rows.length) },
              { label: t('front-of-house.hours.total'), value: hours(d.totalMinutes) },
            ]"
          />
          <EmptyState
            v-if="!d.rows.length"
            :title="t('front-of-house.hours.empty.title')"
            :description="t('front-of-house.hours.empty.description')"
            icon="i-lucide-clock"
          />
          <TableOrList
            v-else
            :rows="d.rows"
            :columns="columns"
            :label="t('front-of-house.navigation.hours.label')"
          >
            <template #hours-cell="{ row }">
              {{ hours(row.original.minutes) }}
            </template>
            <template #item="{ row }">
              <RecordListItem
                :name="row.name"
                :description="[t('front-of-house.hours.shifts-worked', { count: row.shiftsWorked }), row.noShows ? t('front-of-house.hours.no-shows-count', { count: row.noShows }) : null].filter(Boolean).join(' · ')"
              >
                <span class="tabular-nums">{{ hours(row.minutes) }}</span>
              </RecordListItem>
            </template>
          </TableOrList>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
