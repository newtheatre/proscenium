<!-- Forward a report (F3): where it went, as a link, such as the tracker issue someone opened for it. -->
<script setup lang="ts">
import type { FeedbackRow } from '../../server/feedback'

const props = defineProps<{ report: FeedbackRow | null, busy: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ forward: [report: FeedbackRow, link: string] }>()
const { t } = useT()
const form = reactive({ link: '' })
watch(open, (now) => { if (now) form.link = '' })
const validate = () => needs({ link: form.link.trim() })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('governance.feedback-queue.forward-title')"
  >
    <template #body>
      <UForm
        id="governance-forward-form"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="props.report && emit('forward', props.report, form.link.trim())"
      >
        <UFormField
          name="link"
          :label="t('governance.feedback-queue.link')"
          :help="t('governance.feedback-queue.link-help')"
          required
        >
          <UInput
            v-model="form.link"
            type="url"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-forward-form"
        :busy="busy"
        :label="t('governance.feedback-queue.move.forwarded')"
        @cancel="open = false"
      />
    </template>
  </UModal>
</template>
