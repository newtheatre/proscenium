<!-- M4: the courses to take first the person will not hold by the session's start, judged at that
     date rather than today. Advice only: booking stays open. -->
<script setup lang="ts">
import type { FirstCourseGap } from '../../server/first'

defineProps<{ gaps: FirstCourseGap[], startsAt: number }>()
const { t } = useT()
const { day } = useDates()
</script>

<template>
  <UAlert
    v-if="gaps.length"
    color="warning"
    variant="subtle"
    icon="i-lucide-milestone"
    :title="t('training.first.gaps-title')"
    :description="t('training.first.gaps-advice', { date: day(startsAt) })"
  >
    <template #actions>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="c in gaps"
          :key="c.id"
          :to="`/members/training/courses/${encodeURIComponent(c.slug)}`"
          color="neutral"
          variant="soft"
          size="sm"
          :icon="c.lapses ? 'i-lucide-calendar-clock' : 'i-lucide-circle-dashed'"
          :label="c.title"
          :aria-label="t(c.lapses ? 'training.first.lapses-course' : 'training.first.not-held-course', { course: c.title })"
        />
      </div>
    </template>
  </UAlert>
</template>
