<!-- The call editor's buttons: save; publish or delete a draft; cancel a published call, which first
     asks for the note everyone called will get. -->
<script setup lang="ts">
import type { CallState } from '../../shared/states'

defineProps<{ state: CallState | null, busy: boolean, confirming: boolean, noteGiven: boolean }>()
const cancelling = defineModel<boolean>('cancelling', { default: false })
const emit = defineEmits<{ publish: [], remove: [], cancel: [] }>()
const { t } = useT()
</script>

<template>
  <div class="flex w-full flex-wrap items-center gap-2">
    <UButton
      v-if="(state === null || state === 'draft' || state === 'published') && !cancelling"
      type="submit"
      form="rehearsals-call"
      :loading="busy"
      :label="confirming ? t('rehearsals.planner.save-remove') : t('rehearsals.planner.save')"
    />
    <template v-if="state === 'draft'">
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-send"
        :loading="busy"
        :label="t('rehearsals.planner.publish')"
        @click="emit('publish')"
      />
      <UButton
        color="error"
        variant="ghost"
        icon="i-lucide-trash-2"
        :label="t('rehearsals.planner.delete')"
        class="ms-auto"
        @click="emit('remove')"
      />
    </template>
    <template v-if="state === 'published'">
      <UButton
        v-if="cancelling"
        color="error"
        :disabled="!noteGiven"
        :loading="busy"
        :label="t('rehearsals.planner.cancel-send')"
        @click="emit('cancel')"
      />
      <UButton
        color="error"
        variant="ghost"
        :label="cancelling ? t('rehearsals.planner.keep') : t('rehearsals.planner.cancel')"
        class="ms-auto"
        @click="cancelling = !cancelling"
      />
    </template>
  </div>
</template>
