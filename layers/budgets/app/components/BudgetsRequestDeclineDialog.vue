<!-- Declining a request to spend (BC-16): a note the requester reads, with a refusal kept inside the dialog. -->
<script setup lang="ts">
type Refusal = ReturnType<ReturnType<typeof useRefusal>['toRefusal']>

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ send: (note: string) => Promise<Refusal | null> }>()

const { t } = useT()
const { fieldErrors } = useRefusal()
const note = ref('')
const noteEl = useFormRef('noteEl')
const refusal = ref<Refusal | null>(null)
watch(open, (now) => {
  if (!now) return
  note.value = ''
  refusal.value = null
})
async function submit() {
  refusal.value = await props.send(note.value)
  if (refusal.value) noteEl.value?.setErrors(fieldErrors(refusal.value))
  else open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('budgets.screens.approvals.decline')"
  >
    <template #body>
      <UForm
        id="budgets-decline"
        ref="noteEl"
        :state="{ note }"
        :validate="() => needs({ note })"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="note"
          :label="t('budgets.screens.approvals.note')"
          :help="t('budgets.screens.approvals.note-help')"
          required
        >
          <UTextarea
            v-model="note"
            maxlength="500"
            :rows="3"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="budgets-decline"
        :loading="noteEl?.loading"
        :label="t('budgets.screens.approvals.decline')"
      />
    </template>
  </UModal>
</template>
