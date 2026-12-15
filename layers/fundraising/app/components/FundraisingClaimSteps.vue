<!-- What moves a claim on, by its state: make a draft ready; download and submit a ready one; record HMRC's
     payment of a submitted one. Gathering again, taking it back to draft and cancelling sit in the menu. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const props = defineProps<{ state: 'draft' | 'ready' | 'submitted' | 'paid' | 'cancelled', busy: string | null, canSubmit: boolean, schedule: string }>()
const emit = defineEmits<{ run: [step: 'refresh' | 'ready' | 'reopen' | 'cancel'], submit: [], pay: [] }>()
const { t } = useT()
const menu = computed<DropdownMenuItem[][]>(() => {
  const groups: DropdownMenuItem[][] = []
  if (props.state === 'draft') groups.push([{ label: t('fundraising.claim.refresh'), icon: 'i-lucide-refresh-cw', onSelect: () => emit('run', 'refresh') }])
  if (props.state === 'ready') groups.push([{ label: t('fundraising.claim.reopen'), icon: 'i-lucide-undo-2', onSelect: () => emit('run', 'reopen') }])
  if (props.state === 'draft' || props.state === 'ready') groups.push([{ label: t('fundraising.claim.cancel'), icon: 'i-lucide-x', color: 'error', onSelect: () => emit('run', 'cancel') }])
  return groups
})
</script>

<template>
  <UButton
    v-if="state === 'draft'"
    icon="i-lucide-check"
    :loading="busy === 'ready'"
    :label="t('fundraising.claim.make-ready')"
    @click="emit('run', 'ready')"
  />
  <template v-else-if="state === 'ready'">
    <UButton
      :to="schedule"
      external
      download
      icon="i-lucide-download"
      :color="canSubmit ? 'neutral' : 'primary'"
      :variant="canSubmit ? 'outline' : 'solid'"
      :label="t('fundraising.claim.download')"
    />
    <UButton
      v-if="canSubmit"
      icon="i-lucide-send"
      :label="t('fundraising.claim.record-submission')"
      @click="emit('submit')"
    />
  </template>
  <UButton
    v-else-if="state === 'submitted' && canSubmit"
    icon="i-lucide-banknote"
    :label="t('fundraising.claim.record-payment')"
    @click="emit('pay')"
  />
  <RowActions
    :items="menu"
    :label="t('fundraising.claim.more')"
    size="md"
    variant="outline"
    :loading="busy === 'refresh' || busy === 'reopen' || busy === 'cancel'"
  />
</template>
