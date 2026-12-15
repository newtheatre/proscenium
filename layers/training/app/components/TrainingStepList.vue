<!-- K2's Steps tab: the steps of one version in order, each with its kind and how often it is needed. -->
<script setup lang="ts">
import type { Step } from '../../server/courses'

defineProps<{ steps: Step[], label: string, /** Where a lesson step's editor is, under the course's address. */ coursePath?: string, flush?: boolean }>()
const { t } = useT()
const { describe } = useStepWords()
const ICON = { session: 'i-lucide-users', practical: 'i-lucide-hand', activity: 'i-lucide-calendar-check', reading: 'i-lucide-book-open', lesson: 'i-lucide-monitor-play', quiz: 'i-lucide-list-checks', certificate: 'i-lucide-file-badge', declaration: 'i-lucide-file-pen' } as const
</script>

<template>
  <RecordList
    :label="label"
    :flush="flush"
  >
    <RecordListItem
      v-for="(step, i) in steps"
      :key="step.id"
      :icon="ICON[step.kind]"
      :name="`${i + 1}. ${step.title}`"
      :description="describe(step)"
    >
      <UButton
        v-if="coursePath && step.kind === 'lesson'"
        color="neutral"
        variant="outline"
        icon="i-lucide-monitor-play"
        :label="t('training.lesson-editor.open')"
        :aria-label="t('training.lesson-editor.open-named', { title: step.title })"
        :to="`${coursePath}/steps/${encodeURIComponent(step.id)}/lesson`"
      />
    </RecordListItem>
  </RecordList>
</template>
