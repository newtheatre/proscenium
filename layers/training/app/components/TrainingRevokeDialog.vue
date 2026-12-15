<!-- K6's "Revoke" (TR-19): names the person and the course and says it cannot be undone; a code and a
     note are required. The note is shown to the person and to those who may revoke. -->
<script setup lang="ts">
import { REVOKE_CODES, type RevokeCode } from '../../shared/states'

const props = defineProps<{ recordId: string, name: string, course: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ revoked: [] }>()
const { t } = useT()
const act = useTrainingAct()
const toast = useToast()
const { refusal, busy, attempt } = useDialogAct()
const form = reactive<{ code: RevokeCode | undefined, note: string }>({ code: undefined, note: '' })
const codes = computed(() => REVOKE_CODES.map(value => ({ value, label: t(`training.revoke-codes.${value}`) })))
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { code: undefined, note: '' })
  refusal.value = null
})

async function revoke() {
  const body = { code: form.code, note: form.note.trim() }
  if (!await attempt(() => act(`/api/training/records/${encodeURIComponent(props.recordId)}/revoke`, { method: 'POST', body }))) return
  toast.add({ title: t('training.revoke-form.done', { name: props.name, course: props.course }), color: 'success' })
  open.value = false
  emit('revoked')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('training.revoke-form.title', { name, course })"
    :description="t('training.revoke-form.consequence')"
  >
    <template #body>
      <UForm
        id="training-revoke"
        class="space-y-4"
        :state="form"
        :validate="() => needs({ code: form.code, note: form.note })"
        novalidate
        @submit="revoke"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="code"
          :label="t('training.revoke-form.code')"
          required
        >
          <USelect
            v-model="form.code"
            :items="codes"
          />
        </UFormField>
        <UFormField
          name="note"
          :label="t('training.revoke-form.note')"
          :help="t('training.revoke-form.note-help')"
          required
        >
          <UTextarea
            v-model="form.note"
            :rows="3"
            maxlength="500"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('training.revoke-form.keep')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="training-revoke"
          color="error"
          :label="t('training.revoke-form.submit')"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>
