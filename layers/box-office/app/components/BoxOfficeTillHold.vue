<!-- The till selling from a staff hold (BO-36): which hold, how many places it has left and where,
     and a way to stop. A hold whose performance the desk is not selling now is only explained. -->
<script setup lang="ts">
import type { TillHold } from '../composables/useTillHold'

defineProps<{ hold: TillHold, here: boolean, locked: boolean }>()
const emit = defineEmits<{ stop: [] }>()
const { t } = useT()
</script>

<template>
  <UAlert
    color="info"
    variant="subtle"
    icon="i-lucide-lock"
    :title="t('box-office.screens.panel.hold.title', { label: hold.label || t('box-office.holds.unlabelled') })"
    :description="here ? t('box-office.screens.panel.hold.body', { count: hold.held, band: hold.band }) : t('box-office.screens.panel.hold.elsewhere')"
    :actions="locked ? [] : [{ label: t('box-office.screens.panel.hold.stop'), color: 'neutral', variant: 'outline', onClick: () => emit('stop') }]"
  />
</template>
