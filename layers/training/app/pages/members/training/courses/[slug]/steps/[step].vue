<!-- A lesson (M10) or a quiz (M11) of a course the person is taking, at the step's own address. Finishing
     one leads straight on to the next lesson or quiz not yet done, or back to the course. -->
<script setup lang="ts">
import type { LearnerCourse } from '../../../../../../../server/learner'

const { t } = useT()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const stepId = computed(() => String(route.params.step))
const { data, status, error, refresh } = await useAPI<LearnerCourse>(() => `/api/training/me/courses/${encodeURIComponent(slug.value)}`, { key: `training:course:${slug.value}` })
const step = computed(() => data.value?.steps.find(s => s.id === stepId.value))
const back = computed(() => `/members/training/courses/${encodeURIComponent(slug.value)}`)
const onward = computed(() => data.value ? onlineStepAfter(data.value, stepId.value) : null)
const trail = computed(() => [
  { label: t('training.navigation.home.label'), to: '/members/training' },
  { label: t('training.courses.title'), to: '/members/training/courses' },
  { label: data.value?.course.title ?? '', to: back.value },
])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: c }">
      <TrainingLesson
        v-if="step?.action.kind === 'lesson'"
        :course-id="c.course.id"
        :step-id="stepId"
        :trail="trail"
        :back="back"
        :onward="onward"
        :course-title="c.course.title"
      />
      <TrainingQuiz
        v-else-if="step?.action.kind === 'quiz'"
        :course-id="c.course.id"
        :course-title="c.course.title"
        :step-id="stepId"
        :trail="trail"
        :back="back"
        :onward="onward"
      />
      <PageFrame
        v-else
        :title="c.course.title"
        :trail="trail.slice(0, 2)"
      >
        <EmptyState
          icon="i-lucide-circle-help"
          :title="t('training.lesson.not-found')"
          :action="{ label: t('training.quiz.back'), to: back }"
        />
      </PageFrame>
    </template>
  </DataBoundary>
</template>
