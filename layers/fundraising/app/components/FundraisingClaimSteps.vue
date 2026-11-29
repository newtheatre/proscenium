<!-- What moves a claim on, by its state: refresh and make ready a draft; download, submit, reopen or
     cancel a ready one; record HMRC's payment of a submitted one. -->
<script setup lang="ts">
defineProps<{ state: 'draft' | 'ready' | 'submitted' | 'paid' | 'cancelled', busy: string | null, canSubmit: boolean, schedule: string }>()
const emit = defineEmits<{ run: [step: 'refresh' | 'ready' | 'reopen' | 'cancel'], submit: [], pay: [] }>()
const { t } = useT()
</script>

<template>
  <template v-if="state === 'draft'">
    <UButton
      icon="i-lucide-refresh-cw"
      color="neutral"
      variant="outline"
      :loading="busy === 'refresh'"
      :label="t('fundraising.claim.refresh')"
      @click="emit('run', 'refresh')"
    />
    <UButton
      icon="i-lucide-check"
      :loading="busy === 'ready'"
      :label="t('fundraising.claim.make-ready')"
      @click="emit('run', 'ready')"
    />
  </template>
  <template v-else-if="state === 'ready'">
    <UButton
      :to="schedule"
      external
      download
      icon="i-lucide-download"
      color="neutral"
      variant="outline"
      :label="t('fundraising.claim.download')"
    />
    <UButton
      color="neutral"
      variant="outline"
      icon="i-lucide-undo-2"
      :loading="busy === 'reopen'"
      :label="t('fundraising.claim.reopen')"
      @click="emit('run', 'reopen')"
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
    icon="i-lucide-landmark"
    :label="t('fundraising.claim.record-payment')"
    @click="emit('pay')"
  />
  <UButton
    v-if="state === 'draft' || state === 'ready'"
    color="neutral"
    variant="ghost"
    icon="i-lucide-x"
    :loading="busy === 'cancel'"
    :label="t('fundraising.claim.cancel')"
    @click="emit('run', 'cancel')"
  />
</template>
