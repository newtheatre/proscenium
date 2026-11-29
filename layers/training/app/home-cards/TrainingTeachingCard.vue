<!-- The trainer's members' home card (M7): people part-way through their courses, waiting to be signed
     off, and sessions whose attendance is still to mark. Absent while there are neither. -->
<script setup lang="ts">
import type { Teaching } from '../../server/teaching'

const props = defineProps<{ count?: number }>()
const { t } = useT()
const { data } = await useAPI<Teaching>('/api/training/teaching', { key: 'training:teaching' })
const lines = computed(() => [
  data.value?.partWay.length ? t('training.home-card.part-way', { count: data.value.partWay.length }) : null,
  data.value?.toMark.length ? t('training.home-card.to-mark', { count: data.value.toMark.length }) : null,
].filter((l): l is string => !!l))
</script>

<template>
  <div
    v-if="lines.length && props.count"
    class="space-y-3"
  >
    <p
      v-for="line in lines"
      :key="line"
      class="font-medium"
    >
      {{ line }}
    </p>
    <UButton
      to="/members/training/teaching"
      :label="t('training.home-card.teaching-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
