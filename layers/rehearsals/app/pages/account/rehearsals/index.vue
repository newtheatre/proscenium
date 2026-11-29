<!-- My rehearsals (screen M1; RH-31, RH-32): the person's coming calls by day, their own call time
     first, each with its place and running order and their answer; then those that have ended, and
     the link to their calendar feed. A cancelled call is struck through with its note. -->
<script setup lang="ts">
const { t } = useT()
const mine = useMyRehearsals()
const { data, status, error, refresh, days, past, refusal } = mine
const line = (c: Parameters<typeof mine.place>[0]) => [mine.when(c), mine.place(c), mine.order(c) && t('rehearsals.mine.order', { order: mine.order(c) })].filter(Boolean).join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh"
  >
    <PageFrame
      :title="t('rehearsals.navigation.mine.label')"
      width="reading"
    >
      <div class="space-y-6">
        <RefusalNotice :refusal="refusal" />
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
          <RecordList :label="d.day">
            <RecordListItem
              v-for="c in d.calls"
              :key="c.id"
              :to="`/account/rehearsals/${encodeURIComponent(c.id)}`"
              icon="i-lucide-clapperboard"
              :name="mine.name(c)"
              :description="line(c)"
              :muted="c.state === 'cancelled'"
              :class="c.state === 'cancelled' && 'line-through'"
              align="start"
            >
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
          <RecordList :label="t('rehearsals.mine.past')">
            <RecordListItem
              v-for="c in past"
              :key="c.id"
              :to="`/account/rehearsals/${encodeURIComponent(c.id)}`"
              :name="mine.name(c)"
              :description="line(c)"
              muted
            />
          </RecordList>
        </PageSection>
        <PageSection :title="t('rehearsals.mine.calendar')">
          <CalendarFeedPanel />
        </PageSection>
      </div>
    </PageFrame>
  </DataBoundary>
</template>
