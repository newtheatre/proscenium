<!-- M10 A lesson (training-records part 5; TR-40, TR-41): one section at a time with "3 of 5", the
     section list in a drawer, Back, and Next or Done. A practice section moves on with "I've tried it"
     unless its scenario is not open to the person. Done signs the lesson off and goes on to the next
     lesson or quiz, or back to the course, saying when that completed it. -->
<script setup lang="ts">
const props = defineProps<{ courseId: string, courseTitle: string, stepId: string, trail: { label: string, to: string }[], back: string, onward: { title: string, to: string } | null }>()
const { t } = useT()
const toast = useToast()
const { lesson, sections, current, index, last, refusal, go, next } = useLesson(() => props.courseId, () => props.stepId)
// Uploaded videos play in Stream's frame (VD4); embedded ones are still a link.
useVideoFrames(['stream'])
const drawer = ref(false)
const moving = ref(false)

const nextLabel = computed(() => {
  if (last.value) return t('training.lesson.done')
  return current.value?.kind === 'practice' ? t('training.lesson.tried') : t('training.lesson.next')
})

async function forward() {
  moving.value = true
  try {
    const finished = await next()
    if (!finished) return
    if (finished.recordId) {
      toast.add({ title: t('training.course.now-held', { course: props.courseTitle }), color: 'success', icon: 'i-lucide-award' })
      return await navigateTo(props.back)
    }
    toast.add({ title: t('training.lesson.finished'), description: props.onward ? t('training.lesson.next-up', { title: props.onward.title }) : undefined, color: 'success' })
    await navigateTo(props.onward?.to ?? props.back)
  }
  finally {
    moving.value = false
  }
}
function open(at: number) {
  go(at)
  drawer.value = false
}
</script>

<template>
  <DataBoundary
    :data="lesson.data.value"
    :status="lesson.status.value"
    :error="lesson.error.value"
    @retry="lesson.refresh()"
  >
    <template #default="{ data: view }">
      <PageFrame
        :title="view.step.title"
        :trail="trail"
        width="reading"
      >
        <template #status>
          <StatusBadge
            v-if="view.done"
            tone="success"
            :label="t('training.steps.done')"
          />
        </template>
        <template #primary>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-list"
            :label="t('training.lesson.sections')"
            @click="drawer = true"
          />
        </template>
        <EmptyState
          v-if="!current"
          icon="i-lucide-monitor-play"
          :title="t('training.lesson.empty')"
        />
        <article
          v-else
          class="space-y-4"
        >
          <div class="space-y-2">
            <p class="text-sm text-muted">
              {{ t('training.lesson.progress', { at: index + 1, of: sections.length }) }}
            </p>
            <UProgress
              :model-value="index + 1"
              :max="sections.length"
              size="sm"
              :get-value-label="() => t('training.lesson.progress', { at: index + 1, of: sections.length })"
            />
          </div>
          <h2 class="text-xl font-semibold text-highlighted">
            {{ current.title }}
          </h2>
          <TrainingLessonSection
            :section="current"
            :images="lesson.data.value?.images ?? {}"
            :videos="lesson.data.value?.videos ?? {}"
          />
          <RefusalNotice :refusal="refusal" />
        </article>
        <template
          v-if="current"
          #footer
        >
          <div class="flex flex-wrap justify-between gap-2">
            <UButton
              v-if="index > 0"
              color="neutral"
              variant="outline"
              icon="i-lucide-arrow-left"
              :label="t('training.lesson.back')"
              @click="go(index - 1)"
            />
            <span v-else />
            <UButton
              :label="nextLabel"
              :trailing-icon="last ? undefined : 'i-lucide-arrow-right'"
              :loading="moving"
              @click="forward"
            />
          </div>
        </template>
        <USlideover
          v-model:open="drawer"
          :title="t('training.lesson.sections')"
        >
          <template #body>
            <RecordList :label="t('training.lesson.sections')">
              <RecordListItem
                v-for="(s, i) in sections"
                :key="s.id"
                :icon="s.reached ? 'i-lucide-circle-check' : s.open ? 'i-lucide-circle' : 'i-lucide-lock'"
                :name="s.title"
                :description="i === index ? t('training.lesson.here') : s.open ? undefined : t('training.lesson.locked')"
              >
                <UButton
                  v-if="s.open && i !== index"
                  color="neutral"
                  variant="outline"
                  :label="t('training.lesson.open')"
                  :aria-label="t('training.lesson.open-named', { title: s.title })"
                  @click="open(i)"
                />
              </RecordListItem>
            </RecordList>
          </template>
        </USlideover>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
