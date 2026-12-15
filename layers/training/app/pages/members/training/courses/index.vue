<!-- M2 Courses (training-records part 5; amended part 5): live courses with their category, ways to
     learn, about how long they take and the person's own status, or for one not begun, when it can be started: any time online,
     the next session, or none planned yet. Filtered by category, a way to learn, or to the ones not yet held. -->
<script setup lang="ts">
import type { CatalogueRow } from '../../../../../server/learner'
import { WAYS } from '../../../../../shared/states'

const { t } = useT()
const { ways, duration } = useTrainingWords()
const route = useRoute()
const router = useRouter()
const { data, status, error, refresh } = await useAPI<{ courses: CatalogueRow[] }>('/api/training/catalogue', { key: 'training:catalogue' })

// The filters are in the address, so a filtered list is a link and Back returns to it.
const way = computed({
  get: () => (WAYS as readonly string[]).includes(String(route.query.way)) ? String(route.query.way) : 'any',
  set: v => router.replace({ query: { ...route.query, way: v === 'any' ? undefined : v } }),
})
const notHeld = computed({
  get: () => route.query.held === 'no',
  set: v => router.replace({ query: { ...route.query, held: v ? 'no' : undefined } }),
})
// Only the categories that live courses use are offered, alphabetically.
const categories = computed(() => [...new Map((data.value?.courses ?? []).filter(c => c.category).map(c => [c.category!.id, c.category!.label])).entries()]
  .sort(([, a], [, b]) => a.localeCompare(b)))
const category = computed({
  get: () => categories.value.some(([id]) => id === route.query.category) ? String(route.query.category) : 'any',
  set: v => router.replace({ query: { ...route.query, category: v === 'any' ? undefined : v } }),
})
const categoryItems = computed(() => [{ value: 'any', label: t('training.courses.any-category') }, ...categories.value.map(([value, label]) => ({ value, label }))])
const wayItems = computed(() => [{ value: 'any', label: t('training.courses.any-way') }, ...WAYS.map(w => ({ value: w, label: t(`training.ways.${w}`) }))])
const HELD = new Set(['current', 'expiring', 'ends-early'])
const shown = computed(() => (data.value?.courses ?? []).filter(c =>
  (category.value === 'any' || c.category?.id === category.value)
  && (way.value === 'any' || c.ways.includes(way.value as CatalogueRow['ways'][number]))
  && (!notHeld.value || !HELD.has(c.mine?.status ?? 'not-started'))))
const { dayNamed } = useDates()
/** For a course not begun: any time (online, or with no session to come to), the next session, or none planned. */
function when(c: CatalogueRow): { tone: 'info' | 'neutral', label: string } {
  if (!c.needsSession) return { tone: 'info', label: t(c.ways.includes('online') ? 'training.courses.any-time' : 'training.courses.start-any-time') }
  return c.nextSession ? { tone: 'info', label: t('training.courses.next-session', { when: dayNamed(c.nextSession.startsAt) }) } : { tone: 'neutral', label: t('training.courses.no-sessions') }
}
const showAll = () => router.replace({ query: { ...route.query, way: undefined, held: undefined, category: undefined } })
const trail = computed(() => [{ label: t('training.navigation.home.label'), to: '/members/training' }])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame
        :title="t('training.courses.title')"
        :trail="trail"
      >
        <EmptyState
          v-if="!d.courses.length"
          :title="t('training.courses.empty.title')"
          :description="t('training.courses.empty.description')"
          icon="i-lucide-graduation-cap"
        />
        <div
          v-else
          class="space-y-4"
        >
          <div class="flex flex-wrap items-end gap-4">
            <UFormField
              v-if="categories.length"
              :label="t('training.courses.category')"
            >
              <USelect
                v-model="category"
                :items="categoryItems"
                class="min-w-48"
              />
            </UFormField>
            <UFormField :label="t('training.courses.way')">
              <USelect
                v-model="way"
                :items="wayItems"
                class="min-w-48"
              />
            </UFormField>
            <USwitch
              v-model="notHeld"
              :label="t('training.courses.not-held')"
            />
          </div>
          <EmptyState
            v-if="!shown.length"
            icon="i-lucide-search-x"
            :title="t('training.courses.none-match')"
            :description="t('training.courses.none-match-help')"
            :action="{ label: t('training.courses.show-all'), onClick: showAll }"
          />
          <RecordList
            v-else
            :label="t('training.courses.title')"
          >
            <RecordListItem
              v-for="c in shown"
              :key="c.id"
              :to="`/members/training/courses/${encodeURIComponent(c.slug)}`"
              icon="i-lucide-graduation-cap"
              :name="c.title"
              :description="[c.category?.label, ways(c.ways), c.durationMinutes ? duration(c.durationMinutes) : null, c.summary].filter(Boolean).join(' · ')"
            >
              <TrainingStatusBadge
                v-if="c.mine && c.mine.status !== 'not-started'"
                :status="c.mine.status"
                :done="c.mine.done"
                :of="c.mine.of"
              />
              <StatusBadge
                v-else
                v-bind="when(c)"
              />
            </RecordListItem>
          </RecordList>
        </div>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
