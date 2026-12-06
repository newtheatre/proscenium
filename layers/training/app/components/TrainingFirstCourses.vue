<!-- M3: the courses worth holding before this one, each with whether the person holds it. Advice
     only: nothing stops them signing up. -->
<script setup lang="ts">
import type { FirstCourseHeld } from '../../server/first'

const props = defineProps<{ courses: FirstCourseHeld[] }>()
const { t } = useT()
const missing = computed(() => props.courses.filter(c => !c.held).length)
</script>

<template>
  <UAlert
    v-if="courses.length"
    color="neutral"
    variant="outline"
    icon="i-lucide-milestone"
    :title="t('training.first.title')"
    :description="t(missing ? 'training.first.advice' : 'training.first.all-held')"
  >
    <template #actions>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="c in courses"
          :key="c.id"
          :to="`/members/training/courses/${encodeURIComponent(c.slug)}`"
          color="neutral"
          variant="soft"
          size="sm"
          :icon="c.held ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'"
          :label="c.title"
          :aria-label="t(c.held ? 'training.first.held-course' : 'training.first.not-held-course', { course: c.title })"
        />
      </div>
    </template>
  </UAlert>
</template>
