<!-- K2's Results tab (screen K2): each quiz on the live version with its tries, the people who tried,
     how many passed first time, and who has used their tries, each with "Allow another try". -->
<script setup lang="ts">
import type { QuizResult } from '../../server/quiz-results'

const props = defineProps<{ courseId: string }>()
const { t } = useT()
const { brief } = useDates()
const { data, status, error, refresh } = await useAPI<{ quizzes: QuizResult[] }>(() => `/api/training/courses/${encodeURIComponent(props.courseId)}/results`, { key: `training:course-results:${props.courseId}` })
const { allow } = useAnotherTry(refresh)
const PERCENT = 100 // not-policy: a percentage
const facts = (q: QuizResult) => [
  { label: t('training.course-results.attempts'), value: q.attempts },
  { label: t('training.course-results.people'), value: q.people },
  { label: t('training.course-results.first-pass'), value: q.people ? `${Math.round(q.firstPassed / q.people * PERCENT)}%` : t('training.course-results.none-yet'), strong: true },
  { label: t('training.course-results.locked'), value: q.lockedOut.length },
]
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <EmptyState
        v-if="!d.quizzes.length"
        icon="i-lucide-circle-help"
        :title="t('training.course-results.no-quiz')"
      />
      <div
        v-else
        class="space-y-8"
      >
        <PageSection
          v-for="q in d.quizzes"
          :key="q.stepId"
          :title="q.title"
        >
          <div class="space-y-4">
            <FactStrip
              :facts="facts(q)"
              row
            />
            <RecordList
              v-if="q.lockedOut.length"
              :label="t('training.course-results.locked-list', { quiz: q.title })"
              flush
            >
              <RecordListItem
                v-for="p in q.lockedOut"
                :key="p.accountId"
                icon="i-lucide-lock"
                :name="p.name ?? t('training.teaching.no-name')"
                :description="t('training.course-results.next-try', { when: brief(p.nextTryAt) })"
              >
                <template #trailing>
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-rotate-ccw"
                    :label="t('training.teaching.allow')"
                    loading-auto
                    @click="allow(p)"
                  />
                </template>
              </RecordListItem>
            </RecordList>
          </div>
        </PageSection>
      </div>
    </template>
  </DataBoundary>
</template>
