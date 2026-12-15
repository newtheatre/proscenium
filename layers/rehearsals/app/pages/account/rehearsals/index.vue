<!-- My rehearsals (screen M1; RH-31, RH-32): the person's coming calls by day, their own call time
     first, each with its place and running order and their answer; then those that have ended, and
     their calendar feed (a link alone once they have its address). A cancelled call is struck through with its note. A production
     asking for the person's availability says so first, one tap from answering. -->
<script setup lang="ts">
const { t } = useT()
const mine = useMyRehearsals()
const { data, status, error, refresh, days, past, refusal, feed } = mine
// Rehearsals needs Availability, so the requests asking this person sit here, where they look for rehearsals.
const asked = await useAPI<{ requests: { id: string, title: string, dueOn: string, state: string, open: boolean }[] }>('/api/availability/requests', { key: 'availability:asked' })
const toAnswer = computed(() => (asked.data.value?.requests ?? []).filter(r => r.open && r.state === 'asked'))
const { dayBrief } = useDates()
const line = (c: Parameters<typeof mine.place>[0]) => [mine.when(c), mine.place(c), mine.order(c) && t('rehearsals.mine.order', { order: mine.order(c) })].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="t('rehearsals.navigation.mine.label')"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh"
    >
      <div class="space-y-6">
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-for="r in toAnswer"
          :key="r.id"
          color="info"
          variant="subtle"
          icon="i-lucide-calendar-check"
          :title="t('rehearsals.mine.asked', { title: r.title, due: dayBrief(r.dueOn) })"
          :description="t('rehearsals.mine.asked-help')"
          :actions="[{ label: t('rehearsals.mine.asked-answer'), to: `/members/availability/requests/${encodeURIComponent(r.id)}` }]"
        />
        <EmptyState
          v-if="!days.length"
          :title="t('rehearsals.mine.none')"
          :description="t('rehearsals.mine.none-description')"
          icon="i-lucide-calendar-clock"
        />
        <PageSection
          v-for="d in days"
          :key="d.day"
          :title="d.day"
        >
          <RecordList
            :label="d.day"
          >
            <RecordListItem
              v-for="c in d.calls"
              :key="c.id"
              :to="`/account/rehearsals/${encodeURIComponent(c.id)}`"
              icon="i-lucide-clapperboard"
              :name="mine.name(c)"
              :description="line(c)"
              :muted="c.state === 'cancelled'"
              align="start"
            >
              <template
                v-if="c.state === 'cancelled'"
                #name
              >
                <span class="line-through">{{ mine.name(c) }}</span>
              </template>
              <RehearsalsMyCallStatus :call="c" />
              <template #below>
                <p
                  v-if="c.cancelNote"
                  class="px-4 pb-2 text-sm text-muted"
                >
                  {{ c.cancelNote }}
                </p>
                <RehearsalsMyCallAnswer
                  :call="c"
                  :mine="mine"
                  quiet
                  class="px-4 pb-3"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="past.length"
          :title="t('rehearsals.mine.past')"
        >
          <RecordList
            :label="t('rehearsals.mine.past')"
          >
            <RecordListItem
              v-for="c in past"
              :key="c.id"
              :to="`/account/rehearsals/${encodeURIComponent(c.id)}`"
              icon="i-lucide-clapperboard"
              :name="mine.name(c)"
              :description="line(c)"
              muted
            />
          </RecordList>
        </PageSection>
        <PageSection
          v-if="!feed"
          :title="t('rehearsals.mine.calendar')"
        >
          <CalendarFeedPanel />
        </PageSection>
        <p
          v-else
          class="flex flex-wrap items-center gap-x-2 text-sm text-muted"
        >
          <UIcon
            name="i-lucide-calendar-check"
            class="size-4"
          />
          {{ t('rehearsals.mine.in-calendar') }}
          <ULink
            to="/account/calendar"
            class="text-primary underline"
          >
            {{ t('rehearsals.mine.calendar-link') }}
          </ULink>
        </p>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
