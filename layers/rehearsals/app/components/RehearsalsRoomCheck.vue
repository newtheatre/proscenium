<!-- What Spaces would say to the chosen room at this time (RH-18, rule C6): free, needing approval,
     or taken, with its nearest free time to move to. -->
<script setup lang="ts">
import type { CallForm } from '../utils/callForm'

const props = defineProps<{ productionId: string, callId: string | null }>()
const form = defineModel<CallForm>({ required: true })
const { t } = useT()
const { dateTime, time } = useDates()
const { check, takeNearest } = useRoomCheck({ productionId: () => props.productionId, callId: () => props.callId, form: form.value })
const shown = computed(() => {
  const c = check.value
  if (!c) return null
  if (c.outcome === 'confirm') return { color: 'success' as const, icon: 'i-lucide-circle-check', title: t('rehearsals.room-check.free') }
  if (c.outcome === 'request') return { color: 'info' as const, icon: 'i-lucide-clock', title: t('rehearsals.room-check.request') }
  return { color: 'warning' as const, icon: 'i-lucide-triangle-alert', title: c.reason ?? t('rehearsals.room-check.refused') }
})
</script>

<template>
  <UAlert
    v-if="shown && check"
    :color="shown.color"
    variant="subtle"
    :icon="shown.icon"
    :title="shown.title"
    :description="check.nearest ? t('rehearsals.room-check.nearest', { when: dateTime(check.nearest.startsAt), until: time(check.nearest.endsAt) }) : check.remedy ?? undefined"
    :actions="check.nearest ? [{ label: t('rehearsals.room-check.use-nearest'), color: 'neutral', variant: 'outline', onClick: takeNearest }] : undefined"
    role="status"
  />
</template>
