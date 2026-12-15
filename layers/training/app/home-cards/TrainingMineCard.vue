<!-- The members' home card: the most urgent of the person's training news (M1's first card), such as
     "First aid expires in 20 days" with its action, and the way to the rest. Absent while there is none. -->
<script setup lang="ts">
import type { MyTraining } from '../../server/learner'

const props = defineProps<{ count?: number }>()
const { t } = useT()
const { data } = await useAPI<MyTraining>('/api/training/me', { key: 'training:me' })
const nudges = useTrainingNudges(data)
const first = computed(() => nudges.value[0])
</script>

<template>
  <div
    v-if="first && props.count"
    class="space-y-3"
  >
    <p class="font-medium">
      {{ first.title }}
    </p>
    <p
      v-if="first.description"
      class="text-sm text-muted"
    >
      {{ first.description }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton
        :to="first.action.to"
        :label="first.action.label"
        color="neutral"
        variant="outline"
      />
      <UButton
        v-if="nudges.length > 1"
        to="/members/training"
        :label="t('training.home-card.more', { count: nudges.length - 1 })"
        color="neutral"
        variant="ghost"
        trailing-icon="i-lucide-arrow-right"
      />
    </div>
  </div>
</template>
