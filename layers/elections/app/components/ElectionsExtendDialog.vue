<!-- Extend voting (EL-23, rule E7): a later close and a reason, which goes to everyone entitled in
     the notice. Voting never shortens, so the field starts at the current close. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/elections'
import type { ElectionView } from '../../shared/views'
import { extendInput } from '../../server/input'

const props = defineProps<{ election: ElectionView }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ extended: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const extendForm = useFormRef('extendForm')
const state = reactive({ votingClosesAt: props.election.votingClosesAt as number | null, reason: '' })
watch(open, (now) => {
  if (now) Object.assign(state, { votingClosesAt: props.election.votingClosesAt, reason: '' })
})

async function submit() {
  if (!await send(`/api/elections/${encodeURIComponent(props.election.id)}/extend`, { ...state }, { form: extendForm.value })) return
  toast.add({ title: t('elections.extend.done'), color: 'success' })
  open.value = false
  emit('extended')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('elections.extend.title', { title: election.title })"
    :description="t('elections.extend.description')"
  >
    <template #body>
      <UForm
        id="elections-extend"
        ref="extendForm"
        :schema="extendInput"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="votingClosesAt"
          :label="t('elections.extend.closes')"
          required
        >
          <FieldDateTime
            v-model="state.votingClosesAt"
            :min="election.votingClosesAt"
          />
        </UFormField>
        <UFormField
          name="reason"
          :label="t('elections.extend.reason')"
          :help="t('elections.extend.reason-help')"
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
          :label="t('elections.extend.keep')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="elections-extend"
          :loading="extendForm?.loading"
          :label="t('elections.extend.submit')"
        />
      </div>
    </template>
  </UModal>
</template>
