<!-- A status always carries a word, and pairs its colour with a shape, so it never depends on
     colour alone. Status colours are fixed: success, warning and danger never follow the brand. -->
<script setup lang="ts">
import { stateTone, type StatusTone } from '../utils/state-tone'

const props = defineProps<{
  label: string
  /** The state's key (`draft`, `scheduled`, `cancelled`), which picks the same colour in every module. */
  state?: string
  /** Only where the state's key does not say it, such as a figure past a limit. */
  tone?: StatusTone
}>()

const look = computed(() => ({
  success: { color: 'success', icon: 'i-lucide-circle-check' },
  warning: { color: 'warning', icon: 'i-lucide-triangle-alert' },
  danger: { color: 'error', icon: 'i-lucide-octagon-alert' },
  info: { color: 'info', icon: 'i-lucide-info' },
  neutral: { color: 'neutral', icon: 'i-lucide-circle-dashed' },
} as const)[props.tone ?? stateTone(props.state ?? '')])
</script>

<template>
  <UBadge
    :color="look.color"
    :icon="look.icon"
    :label="label"
  />
</template>
