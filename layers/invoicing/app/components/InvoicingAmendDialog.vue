<!-- After issue (I-15): a corrected email, the note for us and whether reminders go. Nothing printed
     on the invoice changes; a corrected address can then be sent the invoice again. -->
<script setup lang="ts">
const props = defineProps<{ invoiceId: string, version: number, kind: 'invoice' | 'credit_note', billToEmail: string | null, internalNote: string, remindersOn: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const form = reactive({ billToEmail: '', internalNote: '', remindersOn: true })
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { billToEmail: props.billToEmail ?? '', internalNote: props.internalNote, remindersOn: props.remindersOn })
  refusal.value = null
})

async function save() {
  refusal.value = null
  try {
    await $api(`/api/invoicing/invoices/${props.invoiceId}`, { method: 'PATCH', body: { billToEmail: form.billToEmail.trim() || null, internalNote: form.internalNote, remindersOn: form.remindersOn, version: props.version } })
    open.value = false
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('invoicing.screens.amend.title')"
    :description="t('invoicing.screens.amend.help')"
  >
    <template #body>
      <UForm
        id="invoicing-amend"
        ref="formEl"
        :state="form"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="billToEmail"
          :label="t('invoicing.screens.amend.email')"
          :help="t('invoicing.screens.amend.email-help')"
        >
          <UInput
            v-model="form.billToEmail"
            type="email"
            autocomplete="off"
            maxlength="254"
          />
        </UFormField>
        <UCheckbox
          v-if="kind === 'invoice'"
          v-model="form.remindersOn"
          name="remindersOn"
          :label="t('invoicing.screens.amend.reminders')"
          :description="t('invoicing.screens.amend.reminders-help')"
        />
        <UFormField
          name="internalNote"
          :label="t('invoicing.screens.draft.internal-note')"
          :help="t('invoicing.screens.draft.internal-note-help')"
        >
          <UTextarea
            v-model="form.internalNote"
            :rows="2"
            maxlength="1000"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="invoicing-amend"
        :loading="formEl?.loading"
        :label="t('invoicing.screens.amend.save')"
      />
    </template>
  </UModal>
</template>
