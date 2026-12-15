<!-- The top of Your engagement (CO-20): what the contact owes, each linking to its section below;
     every date in time order with Add to calendar; and the sales, where the theatre lets them see them. -->
<script setup lang="ts">
import type { EngagementVisit, ToDo, VisitDate } from '../../shared/views'

const props = defineProps<{ engagementId: string, title: string }>()
const { t } = useT()
const dates = useDates()
const { money } = useMoneyText()
const toDoWords = useToDoWords()
const { data } = await useAPI<EngagementVisit>(() => `/api/companies/engagements/${props.engagementId}/visit`, { key: `companies:mine:visit:${props.engagementId}` })
const SECTION: Record<ToDo['kind'], string> = { 'name-guests': '#guests', 'answer-agreement': '#agreement', 'add-people': '#schedule', 'agree-settlement': '#settlement' }
const ICON: Record<VisitDate['kind'], string> = { performance: 'i-lucide-theater', call: 'i-lucide-clock', booking: 'i-lucide-door-open' }
const upcoming = computed(() => (data.value?.dates ?? []).filter(d => !d.cancelled))
const salesFacts = computed(() => {
  const s = data.value?.sales
  if (!s) return []
  return [
    ...(s.sold === null ? [] : [{ label: t('companies.visit.sold'), value: String(s.sold) }]),
    ...(s.grossMinor === null ? [] : [{ label: t('companies.visit.gross'), value: money(s.grossMinor, s.currency) }]),
  ]
})
const describe = (d: VisitDate) => [t('companies.calls.when', { from: dates.dateTime(d.startsAt), to: dates.time(d.endsAt) }), d.place].filter(Boolean).join(' · ')

function addToCalendar() {
  const events = upcoming.value.map((d, i) => ({ uid: `${props.engagementId}-${d.kind}-${i}-${d.startsAt}`, title: `${props.title}: ${d.title}`, startsAt: d.startsAt, endsAt: d.endsAt, location: d.place ?? undefined, url: window.location.href }))
  saveTextFile(calendarFile(events, 'Companies'), `${props.title.replace(/[^\w-]+/g, '-').toLowerCase()}.ics`, 'text/calendar;charset=utf-8')
}
</script>

<template>
  <div
    v-if="data"
    class="space-y-6"
  >
    <PageSection :title="t('companies.mine.to-do')">
      <RecordList
        v-if="data.toDo.length"
        flush
      >
        <RecordListItem
          v-for="item in data.toDo"
          :key="item.kind"
          :to="SECTION[item.kind]"
          icon="i-lucide-circle-alert"
          :name="toDoWords(item)"
        />
      </RecordList>
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('companies.mine.nothing-to-do') }}
      </p>
    </PageSection>
    <PageSection
      :title="t('companies.visit.dates')"
      :description="t('companies.visit.dates-description')"
    >
      <template
        v-if="upcoming.length"
        #actions
      >
        <UButton
          :label="t('companies.visit.add-to-calendar')"
          icon="i-lucide-calendar-plus"
          color="neutral"
          variant="outline"
          size="sm"
          @click="addToCalendar"
        />
      </template>
      <RecordList
        v-if="data.dates.length"
        flush
      >
        <RecordListItem
          v-for="(d, i) in data.dates"
          :key="i"
          :icon="ICON[d.kind]"
          :name="d.title"
          :description="describe(d)"
          :muted="d.cancelled"
        >
          <StatusBadge
            v-if="d.cancelled"
            :label="t('companies.visit.cancelled')"
            tone="neutral"
          />
        </RecordListItem>
      </RecordList>
      <EmptyState
        v-else
        :title="t('companies.mine.no-dates')"
        icon="i-lucide-calendar"
      />
    </PageSection>
    <PageSection
      v-if="salesFacts.length"
      :title="t('companies.visit.sales')"
    >
      <FactStrip :facts="salesFacts" />
    </PageSection>
  </div>
</template>
