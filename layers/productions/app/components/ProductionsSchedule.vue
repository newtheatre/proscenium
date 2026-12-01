<!-- The production schedule (S17, PD-06): everything dated on the production, by day, from every source
     the viewer may see. A source that could not be read is named, so a gap is never taken for nothing. -->
<script setup lang="ts">
import type { ScheduleEntry, ScheduleUnavailable } from '../../shared/productions'

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const { dayNamed, time } = useDates()
const { data, status, error, refresh } = await useAPI<{ entries: ScheduleEntry[], unavailable: ScheduleUnavailable[] }>(() => `/api/productions/${encodeURIComponent(props.productionId)}/schedule`, { key: `productions:schedule:${props.productionId}` })
const days = computed(() => {
  const out: { day: string, entries: ScheduleEntry[] }[] = []
  for (const e of data.value?.entries ?? []) {
    const label = dayNamed(e.at)
    const group = out.find(g => g.day === label) ?? out[out.push({ day: label, entries: [] }) - 1]!
    group.entries.push(e)
  }
  return out
})
const title = (e: ScheduleEntry) => e.title || t(`productions.schedule.kinds.${e.kind}`)
const hours = (e: ScheduleEntry) => e.endsAt ? t('productions.schedule.from-to', { from: time(e.at), to: time(e.endsAt) }) : time(e.at)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <div class="space-y-6">
        <UAlert
          v-if="d.unavailable.length"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('productions.schedule.unavailable')"
          :description="d.unavailable.map(u => t(u.label)).join(', ')"
        />
        <EmptyState
          v-if="!d.entries.length"
          icon="i-lucide-calendar-days"
          :title="t('productions.schedule.empty')"
        />
        <PageSection
          v-for="g in days"
          :key="g.day"
          :title="g.day"
        >
          <RecordList
            :label="g.day"
            flush
          >
            <RecordListItem
              v-for="e in g.entries"
              :key="`${e.source}:${e.at}:${e.title}`"
              :name="title(e)"
              :description="hours(e)"
              :to="e.to"
              :muted="e.kind === 'performance-cancelled'"
            >
              <UBadge
                v-if="e.underEighteen"
                :label="t('productions.schedule.under-18-late', { names: e.underEighteen.join(', ') })"
                color="warning"
                variant="subtle"
                icon="i-lucide-moon"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </template>
  </DataBoundary>
</template>
