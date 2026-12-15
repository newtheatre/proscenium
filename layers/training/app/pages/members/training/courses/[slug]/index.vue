<!-- M3 A course (training-records part 5; amended part 5): a strip of how it is learnt, how long it takes
     and lasts, a line when it is held or has no session to book (ask for one), then the steps, and
     tabs for sessions and changes only where the course has them. The primary action follows the first
     step not yet done. -->
<script setup lang="ts">
import type { LearnerCourse } from '../../../../../../server/learner'
import type { EvidenceStep } from '../../../../../composables/useEvidenceForm'

const { t } = useT()
const { day, dayLong } = useDates()
const { ways, validFor, duration } = useTrainingWords()
const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug))
const { data, status, error, refresh } = await useAPI<LearnerCourse>(() => `/api/training/me/courses/${encodeURIComponent(slug.value)}`, { key: `training:course:${slug.value}` })

const tab = computed({
  get: () => tabs.value.some(x => x.value === route.query.tab) ? String(route.query.tab) : 'steps',
  set: v => router.replace({ query: { ...route.query, tab: v === 'steps' ? undefined : v } }),
})
// Sessions only for a course taught at them, and what changed only once there is a change to tell.
const tabs = computed(() => {
  const c = data.value
  if (!c) return []
  return [
    { value: 'steps', label: t('training.course.steps') },
    ...(c.steps.some(s => s.kind === 'session') || c.sessions.length ? [{ value: 'sessions', label: t('training.course.sessions'), badge: c.sessions.length || undefined }] : []),
    ...(c.changes.length > 1 ? [{ value: 'changes', label: t('training.course.changes') }] : []),
  ]
})
const panel = ref<EvidenceStep | null>(null)
async function sent() {
  panel.value = null
  await refresh()
}
const act = useTrainingAct()
const toast = useToast()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function ask() {
  refusal.value = null
  try {
    await act(`/api/training/courses/${encodeURIComponent(data.value!.course.id)}/requests`, { method: 'POST', body: {} })
    toast.add({ title: t('training.course.asked-toast'), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const { primary, lead } = useCourseNext(data, { openEvidence: (step) => { panel.value = step }, ask })

const summary = computed(() => {
  const c = data.value
  if (!c) return []
  return [
    { label: t('training.course.ways'), value: ways(c.ways) || t('training.course.no-ways') },
    ...(c.course.durationMinutes ? [{ label: t('training.course.duration'), value: duration(c.course.durationMinutes) }] : []),
    { label: t('training.course.valid-for'), value: validFor(c.course) },
  ]
})
const trail = computed(() => [{ label: t('training.navigation.home.label'), to: '/members/training' }, { label: t('training.courses.title'), to: '/members/training/courses' }])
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
        :title="c.course.title"
        :description="c.course.summary ?? undefined"
        :trail="trail"
      >
        <template #status>
          <TrainingStatusBadge
            v-if="c.mine"
            :status="c.mine.status"
            :done="c.mine.done"
            :of="c.mine.of"
          />
        </template>
        <template #primary>
          <UButton
            v-if="primary?.to"
            :to="primary.to"
            :label="primary.label"
          />
          <UButton
            v-else-if="primary?.run"
            :label="primary.label"
            @click="primary.run"
          />
        </template>
        <div class="space-y-6">
          <RefusalNotice :refusal="refusal" />
          <UAlert
            v-if="lead"
            :color="lead.tone"
            variant="subtle"
            :icon="lead.tone === 'success' ? 'i-lucide-award' : lead.tone === 'info' ? 'i-lucide-bell-ring' : 'i-lucide-calendar-x'"
            :title="t(lead.key, { date: lead.date ? day(lead.date) : '' })"
          />
          <FactStrip :facts="summary" />
          <TrainingFirstCourses :courses="c.first" />
          <UTabs
            v-if="tabs.length > 1"
            v-model="tab"
            :items="tabs"
            :content="false"
            variant="link"
            class="w-fit max-w-full"
          />
          <TrainingCourseSteps
            v-if="tab === 'steps'"
            :course-id="c.course.id"
            :slug="c.course.slug"
            :steps="c.steps"
            :sessions="c.sessions"
            @sessions="tab = 'sessions'"
            @evidence="s => { panel = s }"
            @changed="refresh()"
          />
          <TrainingCourseSessions
            v-else-if="tab === 'sessions'"
            :sessions="c.sessions"
          />
          <RecordList
            v-else
            :label="t('training.course.changes')"
          >
            <RecordListItem
              v-for="v in c.changes"
              :key="v.number"
              icon="i-lucide-history"
              :name="t('training.course.version', { number: v.number, date: v.publishedAt ? dayLong(v.publishedAt) : '' })"
              :description="v.changeNote ?? (v.changeKind ? t(`training.change-kinds.${v.changeKind}`) : t('training.course.first-version'))"
            />
          </RecordList>
        </div>
        <TrainingEvidencePanel
          :course-id="c.course.id"
          :step="panel"
          @close="panel = null"
          @sent="sent"
        />
      </PageFrame>
    </template>
  </DataBoundary>
</template>
