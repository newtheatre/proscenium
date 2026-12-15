<!-- How one of the person's calls stands for them: cancelled, changed since they saw it, their answer. -->
<script setup lang="ts">
import type { MyCall } from '../../shared/mine'

const props = defineProps<{ call: MyCall }>()
const { t } = useT()
const status = computed(() => {
  const c = props.call
  if (c.state === 'cancelled') return { tone: 'neutral' as const, label: t('rehearsals.mine.cancelled') }
  if (c.changed) return { tone: 'warning' as const, label: t('rehearsals.mine.changed') }
  if (c.response === 'cannot') return { tone: 'danger' as const, label: t('rehearsals.mine.cannot-said') }
  if (c.response === 'seen') return { tone: 'success' as const, label: t('rehearsals.mine.seen-said') }
  return null
})
</script>

<template>
  <StatusBadge
    v-if="status"
    :tone="status.tone"
    :label="status.label"
  />
</template>
