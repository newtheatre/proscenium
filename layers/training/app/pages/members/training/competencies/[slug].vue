<!-- M13 A competency (training-records part 5; TR-50): "How to become a First aider", each active way
     as a card in order with what the person already has ticked and the next action per item. The main
     action opens the nearest way's next course. -->
<script setup lang="ts">
const { t } = useT()
const { day } = useDates()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const { page, next, courseTo, name, line, progress } = useCompetencyWays(slug)
const { data, status, error, refresh } = page
await page
const trail = computed(() => [{ label: t('training.navigation.home.label'), to: '/members/training' }, { label: t('training.mine.title'), to: '/members/training/mine' }])
const lead = (held: boolean, until: number | null) => held
  ? until ? t('training.ways.you-hold-until', { date: day(until) }) : t('training.ways.you-hold')
  : t('training.ways.lead')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: c }">
      <PageFrame
        :title="t('training.ways.title', { competency: c.competency.title })"
        :description="c.competency.description ?? undefined"
        :trail="trail"
        width="reading"
      >
        <template #status>
          <StatusBadge
            v-if="c.held"
            tone="success"
            :label="t('training.ways.held')"
          />
        </template>
        <template #primary>
          <UButton
            v-if="next"
            :to="next.to"
            :label="next.label"
          />
        </template>
        <div class="space-y-6">
          <p class="text-muted">
            {{ lead(c.held, c.until) }}
          </p>
          <EmptyState
            v-if="!c.routes.length"
            icon="i-lucide-route"
            :title="t('training.ways.none')"
          />
          <PageSection
            v-for="w in c.routes"
            :key="w.id"
            :title="w.label"
          >
            <template #actions>
              <StatusBadge
                :tone="w.held ? 'success' : 'neutral'"
                :label="w.held ? t('training.ways.held') : progress(w)"
              />
            </template>
            <RecordList
              :label="w.label"
              flush
            >
              <RecordListItem
                v-for="(i, n) in w.items"
                :key="n"
                :icon="i.held ? 'i-lucide-circle-check' : 'i-lucide-circle'"
                :name="name(i)"
                :description="line(i)"
              >
                <UButton
                  v-if="!i.held && courseTo(i)"
                  color="neutral"
                  variant="outline"
                  :to="courseTo(i)"
                  :label="t('training.ways.open-course')"
                  :aria-label="t('training.ways.open', { course: name(i) })"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
