<!-- An age check's outcome, as a status like every other: its tone comes from barAgeCheckOutcomeTone. -->
<script setup lang="ts">
import { barAgeCheckOutcomeTone, type AgeCheckOutcome } from '../composables/useBarAgeChecks'

defineProps<{ outcome: AgeCheckOutcome }>()

const { outcomeLabel } = useBarAgeCheckWords()
</script>

<template>
  <StatusBadge
    :tone="barAgeCheckOutcomeTone(outcome)"
    :label="outcomeLabel(outcome)"
  />
</template>
