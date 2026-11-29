<!-- Rehearsals this week (C2): every production's calls for a week, read-only, filtered to rooms not
     yet confirmed or rooms lost. Each call opens in its production's planner. -->
<script setup lang="ts">
const { t } = useT()
const week = await useRehearsalsWeek()
const { data, status, error, refresh, days, heading, show, step, go, items } = week
const shows = REHEARSALS_WEEK_SHOWS.map(value => ({ value, label: t(`rehearsals.console.show.${value}`) }))
</script>

<template>
  <PageFrame
    :title="t('rehearsals.console.title')"
    :description="t('rehearsals.console.description')"
    width="full"
  >
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <IconButton
        icon="i-lucide-chevron-left"
        :label="t('rehearsals.planner.previous')"
        @click="step(-1)"
      />
      <UButton
        :label="t('rehearsals.console.this-week')"
        color="neutral"
        variant="outline"
        @click="go({ week: undefined })"
      />
      <IconButton
        icon="i-lucide-chevron-right"
        :label="t('rehearsals.planner.next')"
        @click="step(1)"
      />
      <h2
        class="me-auto text-lg font-semibold"
        aria-live="polite"
      >
        {{ heading }}
      </h2>
      <USelect
        :model-value="show"
        :items="shows"
        :aria-label="t('rehearsals.console.show.label')"
        class="w-56"
        @update:model-value="go({ show: $event === 'all' ? undefined : String($event) })"
      />
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <CalendarBoard
        view="week"
        :days="days"
        :items="items"
        :empty="t('rehearsals.console.empty')"
      />
    </DataBoundary>
  </PageFrame>
</template>
