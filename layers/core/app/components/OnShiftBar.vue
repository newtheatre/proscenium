<!-- The on-shift bar (UI-05) on public and members' pages while the person's shift window is open.
     When the window closes the viewer is asked again, so the bar and Tonight in the menu go together. -->
<script setup lang="ts">
const { t } = useT()
const { viewer, refresh } = useViewer()
const shift = computed(() => viewer.value.onShift)

let timer: ReturnType<typeof setTimeout> | undefined
const MAX_DELAY = 2_147_483_647 // not-policy: the largest delay setTimeout accepts
watch(() => shift.value?.until, (until) => {
  clearTimeout(timer)
  if (import.meta.server || !until) return
  timer = setTimeout(() => { void refresh() }, Math.min(Math.max(until - Date.now(), 0), MAX_DELAY))
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <UBanner
    v-if="shift"
    color="primary"
    icon="i-lucide-radio-tower"
    :title="t(shift.label, shift.params ?? {})"
    :actions="[{ label: t('core.on-shift-bar.open'), to: shift.to, color: 'neutral', variant: 'outline', trailingIcon: 'i-lucide-arrow-right' }]"
  />
</template>
