<!-- M11 A quiz (training-records part 5; TR-43, TR-44): the pinned form's questions, then the result
     (score, pass or fail, and the answers as the step allows). After a fail, "Try again" while the
     limit allows, or when the next try opens. A pass leads on to the next lesson or quiz, or says the
     course is now held. -->
<script setup lang="ts">
const props = defineProps<{ courseId: string, courseTitle: string, stepId: string, trail: { label: string, to: string }[], back: string, onward: { title: string, to: string } | null }>()
const { t } = useT()
const { dateTime } = useDates()
const { quiz, state, result, refusal, passed, shut, round, send, again } = useQuiz(() => props.courseId, () => props.stepId)
const answers = ref({})
function retry() {
  answers.value = {}
  again()
}
</script>

<template>
  <DataBoundary
    :data="quiz.data.value"
    :status="quiz.status.value"
    :error="quiz.error.value"
    @retry="quiz.refresh()"
  >
    <template #default="{ data: view }">
      <PageFrame
        :title="view.step.title"
        :trail="trail"
        width="reading"
      >
        <template #status>
          <StatusBadge
            v-if="passed"
            tone="success"
            :label="t('training.quiz.passed')"
          />
          <span
            v-else-if="state?.tries"
            class="text-sm text-muted"
          >
            {{ t('training.steps.tries', { used: state.used, tries: state.tries }) }}
          </span>
        </template>
        <div class="space-y-6">
          <RefusalNotice :refusal="refusal" />
          <template v-if="result">
            <UAlert
              v-if="result.recordId"
              color="success"
              variant="subtle"
              icon="i-lucide-award"
              :title="t('training.course.now-held', { course: courseTitle })"
            />
            <FormsMarkingResult :marking="result" />
            <div class="flex flex-wrap gap-2">
              <UButton
                v-if="!result.passed && !shut"
                :label="t('training.quiz.again')"
                @click="retry"
              />
              <UButton
                v-if="result.passed && onward && !result.recordId"
                :to="onward.to"
                :label="t('training.quiz.next', { title: onward.title })"
                trailing-icon="i-lucide-arrow-right"
              />
              <UButton
                v-else
                :color="result.passed ? undefined : 'neutral'"
                :variant="result.passed ? undefined : 'outline'"
                :to="back"
                :label="t('training.quiz.back')"
              />
            </div>
          </template>
          <EmptyState
            v-else-if="passed"
            icon="i-lucide-circle-check"
            :title="t('training.quiz.already')"
            :action="{ label: t('training.quiz.back'), to: back }"
          />
          <UAlert
            v-else-if="shut"
            color="neutral"
            variant="subtle"
            icon="i-lucide-clock"
            :title="t('training.quiz.used-up', { tries: state!.tries ?? 0, when: dateTime(state!.nextTryAt!), course: courseTitle })"
          />
          <FormsFill
            v-else
            :key="round"
            v-model="answers"
            :definition="view.definition"
            :context="{ today: view.today }"
            :send-label="t('training.quiz.send')"
            :send="send"
          />
          <UAlert
            v-if="result && !result.passed && shut"
            color="neutral"
            variant="subtle"
            icon="i-lucide-clock"
            :title="t('training.quiz.used-up', { tries: state!.tries ?? 0, when: dateTime(state!.nextTryAt!), course: courseTitle })"
          />
        </div>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
