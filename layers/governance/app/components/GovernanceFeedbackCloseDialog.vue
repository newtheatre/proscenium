<!-- Mark done or Dismiss a report (F2), confirmed with an optional note for whoever reads it later,
     such as what was fixed or why it was set aside. -->
<script setup lang="ts">
import { FEEDBACK_LIMITS } from '../../shared/governance'
import type { FeedbackRow } from '../../server/feedback'
import type { FeedbackClose } from '../composables/useFeedbackTriage'

const props = defineProps<{ report: FeedbackRow | null, to: FeedbackClose, busy: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ close: [report: FeedbackRow, to: FeedbackClose, note: string] }>()
const { t } = useT()
const form = reactive({ note: '' })
watch(open, (now) => { if (now) form.note = '' })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(`governance.feedback-queue.close-title.${to}`)"
    :description="t(`governance.feedback-queue.close-consequence.${to}`)"
  >
    <template #body>
      <UForm
        id="governance-feedback-close-form"
        :state="form"
        novalidate
        @submit="props.report && emit('close', props.report, props.to, form.note.trim())"
      >
        <UFormField
          name="note"
          :label="t('governance.feedback-queue.close-note')"
          :help="t('governance.feedback-queue.close-note-help')"
        >
          <UTextarea
            v-model="form.note"
            :rows="3"
            :maxlength="FEEDBACK_LIMITS.note"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-feedback-close-form"
        :busy="busy"
        :label="t(`governance.feedback-queue.move.${to}`)"
        :danger="to === 'dismissed'"
        @cancel="open = false"
      />
    </template>
  </UModal>
</template>
