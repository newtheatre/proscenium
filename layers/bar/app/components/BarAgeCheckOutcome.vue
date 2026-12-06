<!-- An age check's outcome: a refusal stands out; an ID seen is marked done. -->
<script setup lang="ts">
import type { AgeCheckOutcome } from '../composables/useBarAgeChecks'

defineProps<{ outcome: AgeCheckOutcome }>()

const { outcomeLabel } = useBarAgeCheckWords()
</script>

<template>
  <StatusBadge
    v-if="outcome === 'refused'"
    tone="warning"
    :label="outcomeLabel(outcome)"
  />
  <UBadge
    v-else
    :color="outcome === 'id_checked' ? 'success' : 'neutral'"
    icon="i-lucide-circle-check"
    :label="outcomeLabel(outcome)"
  />
</template>
