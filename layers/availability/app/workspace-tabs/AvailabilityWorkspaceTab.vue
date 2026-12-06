<!-- The Availability tab of a production's workspace (AV-24): the person's own week on a read-only grid, their
     later busy and maybe days in words up to the last performance, and the open requests asking them for this
     production. Nobody else's availability shows here; changing it is on My availability. -->
<script setup lang="ts">
import { addDays, clockOf } from '../../shared/grid'
import type { AskedState, ShownLevel } from '../../shared/levels'

interface Tab { from: string, to: string, days: { date: string, pieces: { start: number, end: number, level: ShownLevel, reason?: string }[] }[], requests: { id: string, title: string, dueOn: string, state: AskedState }[] }

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const dates = useDates()
const states = useRequestStates()
const { data, status, error, refresh } = await useAPI<Tab>(() => `/api/availability/productions/${encodeURIComponent(props.productionId)}`, { key: `availability:production:${props.productionId}` })
const DAY_MINUTES = 1440 // not-policy: a whole day
const times = (p: { start: number, end: number }) => p.start === 0 && p.end >= DAY_MINUTES ? t('availability.production-tab.all-day') : t('availability.production-tab.between', { from: clockOf(p.start), until: clockOf(p.end % DAY_MINUTES) })
// The first days at a glance on the grid (three on a phone, as on My availability); the words list only the days after.
const phone = useScreenQuery('(max-width: 767px)') // not-policy: Tailwind's md breakpoint
const glanceTo = (d: Tab) => {
  const end = addDays(d.from, (phone.value ? 3 : 7) - 1) // not-policy: spec part 5, three days on a phone and a week otherwise
  return end < d.to ? end : d.to
}
const later = (d: Tab) => d.days.filter(day => day.date > glanceTo(d))
const line = (pieces: Tab['days'][number]['pieces']) => pieces.map(p => [times(p), t(`availability.levels.${p.level}`), p.reason].filter(Boolean).join(' ')).join('; ')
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
        <PageSection
          v-if="d.requests.length"
          :title="t('availability.production-tab.asked')"
        >
          <RecordList
            :label="t('availability.production-tab.asked')"
            flush
          >
            <RecordListItem
              v-for="r in d.requests"
              :key="r.id"
              :name="r.title"
              :description="t('availability.production-tab.answer-by', { due: dates.dayBrief(r.dueOn) })"
              :to="`/members/availability/requests/${encodeURIComponent(r.id)}`"
            >
              <StatusBadge
                :tone="states.tone(r.state)"
                :label="states.label(r.state)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          :title="t('availability.production-tab.mine')"
          :description="t('availability.production-tab.mine-help', { period: dates.range(d.from, d.to) })"
        >
          <template #actions>
            <UButton
              to="/members/availability"
              color="neutral"
              variant="outline"
              icon="i-lucide-calendar-check"
              :label="t('availability.production-tab.change')"
            />
          </template>
          <EmptyState
            v-if="!d.days.length"
            icon="i-lucide-calendar-check"
            :title="t('availability.production-tab.clear')"
            :description="t('availability.production-tab.clear-help')"
          />
          <div
            v-else
            class="space-y-4"
          >
            <AvailabilityWeekGlance
              :from="d.from"
              :to="glanceTo(d)"
            />
            <RecordListGroup
              v-if="later(d).length"
              :title="t('availability.production-tab.later')"
            >
              <RecordListItem
                v-for="day in later(d)"
                :key="day.date"
                :name="dates.dayNamed(day.date)"
                :description="line(day.pieces)"
              />
            </RecordListGroup>
          </div>
        </PageSection>
      </div>
    </template>
  </DataBoundary>
</template>
