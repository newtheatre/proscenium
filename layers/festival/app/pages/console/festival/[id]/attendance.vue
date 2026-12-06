<!-- Attendance (C6, FE-23): a festival's door figures and stars by day, space, collection and
     production, with totals and a download. Without door counts it says so instead of noughts (AT-3). -->
<script setup lang="ts">
import { BREAKDOWNS, type AttendanceView } from '../../../../../shared/attendance'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { dayNamed, language } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<AttendanceView>(() => `/api/festival/attendance/${encodeURIComponent(id.value)}`, { key: `festival:attendance:${id.value}` })
const actions = computed(() => [{ label: t('festival.attendance.download'), icon: 'i-lucide-download', to: `/api/festival/attendance/${encodeURIComponent(id.value)}/download`, external: true }])
const figure = (n: number | null) => n === null ? '–' : n.toLocaleString(language.value)
const facts = computed(() => data.value
  ? [
      { label: t('festival.attendance.admitted'), value: figure(data.value.total.admitted) },
      { label: t('festival.attendance.counted-in'), value: figure(data.value.total.countedIn), strong: true },
      { label: t('festival.attendance.stars'), value: figure(data.value.total.stars) },
    ]
  : [])

useSeoMeta({ title: () => t('festival.attendance.title') })
</script>

<template>
  <PageFrame
    :title="t('festival.attendance.title')"
    :description="data ? [data.festival, data.from && data.to ? t('festival.attendance.period', { from: dayNamed(data.from), to: dayNamed(data.to) }) : null].filter(Boolean).join(' · ') : undefined"
    :trail="[{ label: data?.festival ?? t('festival.navigation.festivals.label'), to: `/console/festival/${id}` }]"
  >
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="!d.from"
          icon="i-lucide-users"
          :title="t('festival.attendance.no-days.title')"
          :description="t('festival.attendance.no-days.description')"
        />
        <div
          v-else
          class="space-y-8"
        >
          <UAlert
            v-if="d.doors !== 'ok'"
            color="neutral"
            variant="subtle"
            icon="i-lucide-info"
            :title="d.doors === 'module-off' ? t('festival.control.no-counts') : t('festival.attendance.unavailable')"
          />
          <FactStrip
            :facts="facts"
            framed
            row
          />
          <PageSection
            v-for="by in BREAKDOWNS"
            :key="by"
            :title="t(`festival.attendance.by.${by}`)"
          >
            <FestivalAttendanceTable
              :rows="d.tables[by]"
              :label="t(`festival.attendance.by.${by}`)"
              :heading="t(`festival.attendance.column.${by}`)"
              :day="by === 'day'"
              :link="by === 'production' ? r => `/console/programme/productions/${r.key}` : undefined"
            />
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
