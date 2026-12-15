<!-- M8: who on the register has not yet taken the courses to take first, so the trainer knows
     before they start. Advice only; nobody is turned away by it. -->
<script setup lang="ts">
import type { FirstCourse } from '../../server/first'

const props = defineProps<{ sessionId: string }>()
const { t } = useT()
const { data } = useAPI<{ courses: FirstCourse[], missing: { placeId: string, name: string | null, courseIds: string[] }[] }>(
  () => `/api/training/sessions/${encodeURIComponent(props.sessionId)}/first`,
  { key: `training:session-first:${props.sessionId}`, lazy: true, server: false },
)
const titles = computed(() => new Map((data.value?.courses ?? []).map(c => [c.id, c.title])))
const lines = computed(() => (data.value?.missing ?? []).map(m => ({
  id: m.placeId,
  text: t('training.first.register-line', { name: m.name ?? t('training.teaching.no-name'), courses: m.courseIds.map(id => titles.value.get(id) ?? '').join(', ') }),
})))
</script>

<template>
  <UAlert
    v-if="lines.length"
    color="neutral"
    variant="outline"
    icon="i-lucide-milestone"
    :title="t('training.first.register-title')"
  >
    <template #description>
      <ul class="mt-1 list-disc space-y-1 ps-5">
        <li
          v-for="l in lines"
          :key="l.id"
        >
          {{ l.text }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>
