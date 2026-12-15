<!-- Cancel an election (part 3): the reason is shown on its public page, and any ballots already in
     the box are deleted with it, so the dialogue says so before it is pressed. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/elections'
import type { ElectionView } from '../../shared/views'
import { cancelInput } from '../../server/input'

const props = defineProps<{ election: ElectionView }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ cancelled: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const cancelForm = useFormRef('cancelForm')
const state = reactive({ reason: '' })
watch(open, (now) => {
  if (now) state.reason = ''
})

async function submit() {
  if (!await send(`/api/elections/${encodeURIComponent(props.election.id)}/cancel`, { reason: state.reason }, { form: cancelForm.value })) return
  toast.add({ title: t('elections.cancel.done'), color: 'success' })
  open.value = false
  emit('cancelled')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('elections.cancel.title', { title: election.title })"
    :description="t(election.state === 'voting' || election.state === 'closed' ? 'elections.cancel.with-ballots' : 'elections.cancel.description')"
  >
    <template #body>
      <UForm
        id="elections-cancel"
        ref="cancelForm"
        :schema="cancelInput"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="reason"
          :label="t('elections.cancel.reason')"
          :help="t('elections.cancel.reason-help')"
          required
        >
          <UTextarea
            v-model="state.reason"
            :maxlength="LIMITS.reason"
            :rows="3"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('elections.cancel.keep')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="elections-cancel"
          color="error"
          :loading="cancelForm?.loading"
          :label="t('elections.cancel.submit')"
        />
      </div>
    </template>
  </UModal>
</template>
